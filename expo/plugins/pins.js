const DIGEST = /^[A-Za-z0-9+/]{43}=$/;

function pinned(server, value) {
  const digests = String(value ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  if (!digests.length) return null;
  if (!server || !/^https:\/\//.test(server)) throw new Error('LOGIN_PINNED_CA_SPKI needs EXPO_PUBLIC_LOGIN_SERVER to be an https address.');
  if (digests.some((digest) => !DIGEST.test(digest))) throw new Error('LOGIN_PINNED_CA_SPKI takes base64 SHA-256 digests of certificate authority public keys, separated by commas.');
  if (new Set(digests).size < 2) throw new Error('LOGIN_PINNED_CA_SPKI needs at least two different digests: the authority in use and a backup.');
  return { [new URL(server).hostname]: { NSIncludesSubdomains: false, NSPinnedCAIdentities: digests.map((digest) => ({ 'SPKI-SHA256-BASE64': digest })) } };
}

module.exports = { pinned };
