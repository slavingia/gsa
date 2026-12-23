const production = process.env.APP_PROFILE === 'production';

module.exports = {
  dependencies: production ? { 'react-native-ble-plx': { platforms: { ios: null, android: null } } } : {},
};
