const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const { withAndroidManifest, withDangerousMod, withEntitlementsPlist, withInfoPlist, withPodfile } = require('expo/config-plugins');

const { ANDROID_PINS, pinned, pinnedAndroid } = require('./pins');

const OPTIONAL_FEATURES = ['android.hardware.nfc', 'android.hardware.camera', 'android.hardware.camera.front'];

// Only agencies' forms use the keychain module, and they are off in the store build (`hostedForms`).
const FORMS = process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1';
const LEFT_OUT = ['expo-audio', 'expo-camera', 'expo-sharing', 'react-native-ble-plx', 'id-verifier', 'wallet-demo', ...(FORMS ? [] : ['expo-secure-store'])];
const UNUSED_KEYS = ['NSMicrophoneUsageDescription', 'CFBundleURLTypes'];

module.exports = function withLoginOnly(config) {
  config = withPodfile(config, (next) => {
    const list = LEFT_OUT.map((name) => `'${name}'`).join(', ');
    if (!next.modResults.contents.includes('use_expo_modules!\n')) throw new Error('The Podfile no longer calls use_expo_modules! on a line of its own.');
    next.modResults.contents = next.modResults.contents.replace('use_expo_modules!\n', `use_expo_modules!(exclude: [${list}])\n`);
    return next;
  });
  config = withInfoPlist(config, (next) => {
    for (const key of UNUSED_KEYS) delete next.modResults[key];
    if (process.env.LOGIN_ALLOW_LOCAL === '1') next.modResults.CFBundleURLTypes = [{ CFBundleURLSchemes: ['login-proposal-local'] }];
    const pins = pinned(process.env.EXPO_PUBLIC_LOGIN_SERVER, process.env.LOGIN_PINNED_CA_SPKI);
    next.modResults.NSAppTransportSecurity = { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: process.env.LOGIN_ALLOW_LOCAL === '1', ...(pins ? { NSPinnedDomains: pins } : {}) };
    if (process.env.LOGIN_TRIAL === '1') next.modResults.UIFileSharingEnabled = true;
    next.modResults.UIRequiredDeviceCapabilities = ['arm64', 'nfc'];
    return next;
  });
  config = withAndroidManifest(config, (next) => {
    const manifest = next.modResults.manifest;
    const kept = (manifest['uses-feature'] ?? []).filter((feature) => !OPTIONAL_FEATURES.includes(feature.$['android:name']));
    manifest['uses-feature'] = [...kept, ...OPTIONAL_FEATURES.map((name) => ({ $: { 'android:name': name, 'android:required': 'false' } }))];
    if (pinnedAndroid(process.env.EXPO_PUBLIC_LOGIN_SERVER, process.env.LOGIN_PINNED_CA_SPKI)) {
      const application = manifest.application?.[0];
      if (!application) throw new Error('The Android manifest has no application element to carry the pins.');
      application.$['android:networkSecurityConfig'] = `@xml/${ANDROID_PINS}`;
    }
    return next;
  });
  config = withDangerousMod(config, [
    'android',
    (next) => {
      const xml = pinnedAndroid(process.env.EXPO_PUBLIC_LOGIN_SERVER, process.env.LOGIN_PINNED_CA_SPKI);
      if (xml) {
        const folder = join(next.modRequest.platformProjectRoot, 'app/src/main/res/xml');
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, `${ANDROID_PINS}.xml`), xml);
      }
      return next;
    },
  ]);
  return withEntitlementsPlist(config, (next) => {
    if (process.env.LOGIN_PUSH !== '1') delete next.modResults['aps-environment'];
    return next;
  });
};
