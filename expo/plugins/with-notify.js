const { withPlugins } = require('expo/config-plugins');

module.exports = function withNotify(config, props = {}) {
  const enabled = props.enabled ?? process.env.NOTIFY_NATIVE === '1';
  if (!enabled) return config;
  return withPlugins(config, [['expo-notifications', { enableBackgroundRemoteNotifications: false }]]);
};
