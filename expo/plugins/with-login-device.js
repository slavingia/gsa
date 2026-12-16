const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withLoginDevice(config) {
  return withEntitlementsPlist(config, (next) => {
    next.modResults['com.apple.developer.devicecheck.appattest-environment'] = process.env.LOGIN_APP_ATTEST_ENVIRONMENT === 'development' ? 'development' : 'production';
    return next;
  });
};
