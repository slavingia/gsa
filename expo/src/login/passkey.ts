import type { Webauthn } from './pages';

const ES256 = -7;

export function unsupported(ask: Webauthn): string | null {
  if (ask.encoding && ask.encoding !== 'base64') return 'Update the app to use a passkey here.';
  if (ask.kind === 'create' && ask.platform === false) return 'This app adds face or touch unlock only. Add a security key on the website.';
  if (ask.kind === 'create' && ask.algorithms && !ask.algorithms.includes(ES256)) return 'This phone cannot make the kind of passkey asked for.';
  return null;
}

export function flagsOf(attestationObject: Uint8Array): number | null {
  const key = [0x68, 0x61, 0x75, 0x74, 0x68, 0x44, 0x61, 0x74, 0x61];
  for (let at = 0; at + key.length + 3 < attestationObject.length; at += 1) {
    if (!key.every((byte, index) => attestationObject[at + index] === byte)) continue;
    const head = attestationObject[at + key.length];
    const start = at + key.length + (head === 0x58 ? 2 : head === 0x59 ? 3 : head >= 0x40 && head <= 0x57 ? 1 : 0);
    if (start === at + key.length) return null;
    return start + 32 < attestationObject.length ? attestationObject[start + 32] : null;
  }
  return null;
}

/**
 * A salt for a passkey's PRF, or the secret it gives back: exactly 32 bytes, in base64url with or without its padding.
 * Null for anything else, so a passkey with no PRF answers as it did before.
 */
export function prf(value: unknown): string | null {
  const text = typeof value === 'string' ? value.replace(/=+$/, '') : '';
  return /^[A-Za-z0-9_-]{43}$/.test(text) ? text : null;
}
