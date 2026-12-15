const { withEntitlementsPlist } = require('expo/config-plugins');

const ENTITLEMENT = 'com.apple.developer.proximity-reader.identity.display';

module.exports = function withIdVerifier(config, props = {}) {
  const enabled = props.enabled ?? process.env.ID_VERIFIER_DISPLAY === '1';
  if (!enabled) return config;
  return withEntitlementsPlist(config, (c) => {
    c.modResults[ENTITLEMENT] = true;
    return c;
  });
};

module.exports.ENTITLEMENT = ENTITLEMENT;
