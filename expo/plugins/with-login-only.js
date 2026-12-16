const { withAndroidManifest, withEntitlementsPlist, withInfoPlist, withPodfile } = require('expo/config-plugins');

const OPTIONAL_FEATURES = ['android.hardware.nfc', 'android.hardware.camera', 'android.hardware.camera.front'];

const MESSAGES = process.env.NOTIFY_NATIVE === '1';
const FOR_MESSAGES = ['expo-local-authentication', 'expo-notifications', 'expo-sharing', 'expo-document-picker'];
const LEFT_OUT = ['expo-audio', 'expo-camera', 'react-native-ble-plx', 'id-verifier', 'wallet-demo', ...(MESSAGES ? [] : FOR_MESSAGES)];
const UNUSED_KEYS = ['NSMicrophoneUsageDescription', 'CFBundleURLTypes', ...(MESSAGES ? [] : ['NSFaceIDUsageDescription'])];

module.exports = function withLoginOnly(config) {
  config = withPodfile(config, (next) => {
    const list = LEFT_OUT.map((name) => `'${name}'`).join(', ');
    if (!next.modResults.contents.includes('use_expo_modules!\n')) throw new Error('The Podfile no longer calls use_expo_modules! on a line of its own.');
    next.modResults.contents = next.modResults.contents.replace('use_expo_modules!\n', `use_expo_modules!(exclude: [${list}])\n`);
    return next;
  });
  config = withInfoPlist(config, (next) => {
    for (const key of UNUSED_KEYS) delete next.modResults[key];
    if (MESSAGES) next.modResults.NSFaceIDUsageDescription = 'Login checks your face before opening a message from a notification.';
    if (process.env.LOGIN_ALLOW_LOCAL === '1') next.modResults.CFBundleURLTypes = [{ CFBundleURLSchemes: ['login-proposal-local'] }];
    next.modResults.NSAppTransportSecurity = { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: process.env.LOGIN_ALLOW_LOCAL === '1' };
    next.modResults.UIRequiredDeviceCapabilities = ['arm64', 'nfc'];
    return next;
  });
  config = withAndroidManifest(config, (next) => {
    const manifest = next.modResults.manifest;
    const kept = (manifest['uses-feature'] ?? []).filter((feature) => !OPTIONAL_FEATURES.includes(feature.$['android:name']));
    manifest['uses-feature'] = [...kept, ...OPTIONAL_FEATURES.map((name) => ({ $: { 'android:name': name, 'android:required': 'false' } }))];
    return next;
  });
  return withEntitlementsPlist(config, (next) => {
    delete next.modResults['aps-environment'];
    return next;
  });
};
