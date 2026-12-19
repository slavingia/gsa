import { encodeQR } from 'qr';

export type Side = 'request' | 'reply' | 'proof' | 'desk';
const prefix = { request: 'L1Q:', reply: 'L1A:', proof: 'L1P:', desk: 'L1D:' };
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export function codeText(side: Side, bytes: Uint8Array) {
  if (!bytes.length || bytes.length > 1200) throw new Error('Unexpected code length');
  let text = prefix[side];
  for (let i = 0; i < bytes.length; i += 2) {
    const pair = i + 1 < bytes.length;
    const value = pair ? bytes[i] * 256 + bytes[i + 1] : bytes[i];
    text += alphabet[value % 45] + alphabet[Math.floor(value / 45) % 45];
    if (pair) text += alphabet[Math.floor(value / 2025)];
  }
  return text + '.';
}

export function readCode(side: Side, text: string) {
  if (!text.startsWith(prefix[side]) || !text.endsWith('.') || text.length > 1805) return null;
  const data = text.slice(4, -1);
  if (!data.length || data.length % 3 === 1) return null;
  const bytes: number[] = [];
  for (let i = 0; i < data.length; i += 3) {
    const pair = i + 2 < data.length;
    const a = alphabet.indexOf(data[i]), b = alphabet.indexOf(data[i + 1]);
    const c = pair ? alphabet.indexOf(data[i + 2]) : 0;
    const value = a + 45 * b + 2025 * c;
    if (a < 0 || b < 0 || c < 0 || value > (pair ? 65535 : 255)) return null;
    if (pair) bytes.push(value >> 8);
    bytes.push(value & 255);
  }
  return Uint8Array.from(bytes);
}

export function modules(side: Side, bytes: Uint8Array) {
  return encodeQR(codeText(side, bytes), 'raw', { encoding: 'alphanumeric', ecc: 'medium', border: 4 });
}

export function linkModules(link: string) {
  if (link.length > 300) throw new Error('Unexpected link length');
  return encodeQR(link, 'raw', { ecc: 'medium', border: 4 });
}

export type Frame = { width: number; height: number; data: Uint8ClampedArray };

export function renderCode(matrix: boolean[][], size: number): Frame {
  const index = Array.from({ length: size }, (_, i) => Math.floor((i + 0.5) * matrix.length / size));
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    const row = matrix[index[y]];
    for (let x = 0; x < size; x++) {
      if (row[index[x]]) {
        const p = (y * size + x) * 4;
        data[p] = data[p + 1] = data[p + 2] = 0;
      }
    }
  }
  return { width: size, height: size, data };
}
