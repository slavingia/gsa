const { getDefaultConfig } = require('expo/metro-config');

/** Each app is its own Expo project. The code and pictures they share are one folder up, in src/ and assets/. */
module.exports = (project) => {
  const config = getDefaultConfig(project);
  config.watchFolders = [...new Set([...(config.watchFolders ?? []), __dirname])];
  return config;
};
