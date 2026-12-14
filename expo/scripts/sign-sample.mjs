import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

import { elements, signatureInput } from '../src/proof/mdl.ts';

const keys = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const issuer = await keys();
const { publicKey } = await keys();
const { x, y } = await crypto.subtle.exportKey('jwk', publicKey);
const testKey = await crypto.subtle.exportKey('jwk', issuer.publicKey);
const jpeg = readFileSync(new URL('../assets/portraits/jordan.jpg', import.meta.url));
const sample = {
  fields: {
    given_name: 'Jordan', family_name: 'Rivera', birth_date: '1988-04-12',
    document_number: '084723651', expiry_date: '2030-04-12', portrait: jpeg.toString('base64'),
  },
  salts: elements.map(() => randomBytes(16).toString('base64')),
  device: { x: Buffer.from(x, 'base64url').toString('base64'), y: Buffer.from(y, 'base64url').toString('base64') },
  signed: '2026-12-01T00:00:00Z',
  validUntil: '2027-01-01T00:00:00Z',
};
const signed = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, issuer.privateKey, await signatureInput(sample));
const signature = Buffer.from(signed).toString('base64');
writeFileSync('src/proof/utah.json', JSON.stringify({ testKey, sample: { ...sample, signature } }, null, 2) + '\n');
