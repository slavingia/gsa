const { withEntitlementsPlist, withInfoPlist, withPodfile } = require('expo/config-plugins');

const LEFT_OUT = ['expo-audio', 'expo-camera', 'expo-local-authentication', 'expo-notifications', 'expo-sharing', 'react-native-ble-plx', 'id-verifier', 'wallet-demo'];
const UNUSED_KEYS = ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSFaceIDUsageDescription', 'CFBundleURLTypes'];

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
    next.modResults.NSAppTransportSecurity = { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: process.env.LOGIN_ALLOW_LOCAL === '1' };
    next.modResults.UIRequiredDeviceCapabilities = ['arm64', 'nfc'];
    return next;
  });
  return withEntitlementsPlist(config, (next) => {
    delete next.modResults['aps-environment'];
    return next;
  });
};
