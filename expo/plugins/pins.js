const DIGEST = /^[A-Za-z0-9+/]{43}=$/;

function named(server, value) {
  const digests = String(value ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  if (!digests.length) return null;
  if (!server || !/^https:\/\//.test(server)) throw new Error('LOGIN_PINNED_CA_SPKI needs EXPO_PUBLIC_LOGIN_SERVER to be an https address.');
  if (digests.some((digest) => !DIGEST.test(digest))) throw new Error('LOGIN_PINNED_CA_SPKI takes base64 SHA-256 digests of certificate authority public keys, separated by commas.');
  if (new Set(digests).size < 2) throw new Error('LOGIN_PINNED_CA_SPKI needs at least two different digests: the authority in use and a backup.');
  return { host: new URL(server).hostname, digests };
}

function pinned(server, value) {
  const pins = named(server, value);
  if (!pins) return null;
  return { [pins.host]: { NSIncludesSubdomains: false, NSPinnedCAIdentities: pins.digests.map((digest) => ({ 'SPKI-SHA256-BASE64': digest })) } };
}

function pinnedAndroid(server, value) {
  const pins = named(server, value);
  if (!pins) return null;
  if (!/^[A-Za-z0-9.-]+$/.test(pins.host)) throw new Error('LOGIN_PINNED_CA_SPKI needs a plain host name in EXPO_PUBLIC_LOGIN_SERVER.');
  const lines = pins.digests.map((digest) => `      <pin digest="SHA-256">${digest}</pin>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<network-security-config>\n  <base-config cleartextTrafficPermitted="false" />\n  <domain-config cleartextTrafficPermitted="false">\n    <domain includeSubdomains="false">${pins.host}</domain>\n    <pin-set>\n${lines}\n    </pin-set>\n  </domain-config>\n</network-security-config>\n`;
}

module.exports = { pinned, pinnedAndroid, ANDROID_PINS: 'network_security_config' };
