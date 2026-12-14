// The ciphers a passport chip speaks (ICAO Doc 9303, Part 11). Under Basic Access Control: two-key 3DES in CBC
// mode with a zero IV, the ISO 9797-1 "retail" MAC, and SHA-1 key derivation. Under PACE with AES: AES in CBC
// mode, AES-CMAC, and keys derived with SHA-1 or SHA-256.
import { cbc, cmac, ecb } from '@noble/ciphers/aes.js';
import forge from 'node-forge';

import { concat, fromBinary, toBinary, type Bytes } from './bytes';

const ZERO_IV = '\0'.repeat(8);
const raw = () => true;

function run(algorithm: 'DES-CBC' | '3DES-CBC' | 'DES-ECB', key: Bytes, data: Bytes, encrypt: boolean): Bytes {
  const k = toBinary(algorithm === '3DES-CBC' ? concat(key, key.subarray(0, 8)) : key);
  const c = encrypt ? forge.cipher.createCipher(algorithm, k) : forge.cipher.createDecipher(algorithm, k);
  c.start(algorithm === 'DES-ECB' ? {} : { iv: ZERO_IV });
  c.update(forge.util.createBuffer(toBinary(data)));
  (c as unknown as { finish(pad: () => boolean): boolean }).finish(raw);
  return fromBinary(c.output.getBytes());
}

export const encrypt3des = (key: Bytes, data: Bytes) => run('3DES-CBC', key, data, true);
export const decrypt3des = (key: Bytes, data: Bytes) => run('3DES-CBC', key, data, false);

/** ISO 9797-1 padding method 2: a 0x80 byte, then zeros to the next block (8 bytes for 3DES, 16 for AES). */
export function pad(data: Bytes, block = 8): Bytes {
  const out = new Uint8Array(Math.floor(data.length / block) * block + block);
  out.set(data);
  out[data.length] = 0x80;
  return out;
}

export function unpad(data: Bytes): Bytes {
  let end = data.length - 1;
  while (end >= 0 && data[end] === 0) end--;
  if (end < 0 || data[end] !== 0x80) throw new Error('Bad padding');
  return data.subarray(0, end);
}

/** ISO 9797-1 MAC algorithm 3 over data that is already padded. */
export function mac(key: Bytes, padded: Bytes): Bytes {
  const k1 = key.subarray(0, 8);
  const k2 = key.subarray(8, 16);
  const chained = run('DES-CBC', k1, padded, true);
  const last = chained.subarray(chained.length - 8);
  return run('DES-ECB', k1, run('DES-ECB', k2, last, false), true);
}

export function sha1(data: Bytes): Bytes {
  return fromBinary(forge.md.sha1.create().update(toBinary(data)).digest().getBytes());
}

export function sha256(data: Bytes): Bytes {
  return fromBinary(forge.md.sha256.create().update(toBinary(data)).digest().getBytes());
}

function parity(key: Bytes): Bytes {
  return key.map((b) => {
    let ones = 0;
    for (let i = 1; i < 8; i++) ones += (b >> i) & 1;
    return (b & 0xfe) | (ones % 2 === 0 ? 1 : 0);
  });
}

/** Derives a 3DES key from a seed. Counter 1 gives the encryption key and 2 the MAC key. */
export function deriveKey(seed: Bytes, counter: 1 | 2): Bytes {
  return parity(sha1(concat(seed, Uint8Array.of(0, 0, 0, counter))).subarray(0, 16));
}

/** AES on one block, with no chaining. Secure messaging uses it to turn the counter into an IV. */
export const aesBlock = (key: Bytes, block: Bytes): Bytes => ecb(key, { disablePadding: true }).encrypt(block);

/** AES in CBC mode over data already padded to whole blocks. */
export const encryptAes = (key: Bytes, iv: Bytes, data: Bytes): Bytes => cbc(key, iv, { disablePadding: true }).encrypt(data);
export const decryptAes = (key: Bytes, iv: Bytes, data: Bytes): Bytes => cbc(key, iv, { disablePadding: true }).decrypt(data);

/** AES-CMAC (NIST SP 800-38B), cut to the 8 bytes a passport chip uses. */
export const cmac8 = (key: Bytes, data: Bytes): Bytes => cmac(data, key).subarray(0, 8);

/**
 * The key derivation function KDF(K, c) of Doc 9303, Part 11, section 9.7.1, for AES keys: SHA-1 for a 128-bit
 * key, SHA-256 for 192 and 256. Counter 1 gives the encryption key, 2 the MAC key and 3 the PACE password key.
 */
export function deriveAesKey(secret: Bytes, counter: 1 | 2 | 3, length: 16 | 24 | 32): Bytes {
  const input = concat(secret, Uint8Array.of(0, 0, 0, counter));
  return (length === 16 ? sha1(input) : sha256(input)).subarray(0, length);
}

export function randomBytes(n: number): Bytes {
  return fromBinary(forge.random.getBytesSync(n));
}
