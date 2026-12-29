// A signed build takes its own iOS bundle ID from AMERICA_BUNDLE_ID, which Expo reads from
// .env.local (not committed). Without it, the bundle ID in app.json is used.
module.exports = ({ config }) => ({
  ...config,
  ios: { ...config.ios, bundleIdentifier: process.env.AMERICA_BUNDLE_ID || config.ios.bundleIdentifier },
});
