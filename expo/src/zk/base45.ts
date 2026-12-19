// Base45 (RFC 9285): bytes written with the 45 characters a QR code packs tightest, so a proof fits a smaller code
// and every scanner hands it back as plain text.
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export function encode45(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const n = bytes[i] * 256 + bytes[i + 1];
      out += ALPHABET[n % 45] + ALPHABET[Math.floor(n / 45) % 45] + ALPHABET[Math.floor(n / 2025)];
    } else {
      out += ALPHABET[bytes[i] % 45] + ALPHABET[Math.floor(bytes[i] / 45)];
    }
  }
  return out;
}

/** Throws on anything that is not exactly what `encode45` writes. */
export function decode45(text: string): Uint8Array {
  if (text.length % 3 === 1) throw new Error('Invalid length');
  const digits = Array.from(text, (character) => {
    const value = ALPHABET.indexOf(character);
    if (value < 0) throw new Error('Invalid character');
    return value;
  });
  const out: number[] = [];
  for (let i = 0; i < digits.length; i += 3) {
    if (i + 2 < digits.length) {
      const n = digits[i] + digits[i + 1] * 45 + digits[i + 2] * 2025;
      if (n > 0xffff) throw new Error('Invalid group');
      out.push(n >> 8, n & 0xff);
    } else {
      const n = digits[i] + digits[i + 1] * 45;
      if (n > 0xff) throw new Error('Invalid group');
      out.push(n);
    }
  }
  return Uint8Array.from(out);
}
