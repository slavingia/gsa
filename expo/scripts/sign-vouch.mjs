import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { signatureInput } from '../src/proof/mdl.ts';
import { vouch } from '../src/proof/vouch.ts';

const keys = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const issuer = await keys();
const { publicKey } = await keys();
const { x, y } = await crypto.subtle.exportKey('jwk', publicKey);
const testKey = await crypto.subtle.exportKey('jwk', issuer.publicKey);
const sample = {
  fields: {
    given_name: 'Jordan', family_name: 'Rivera', birth_date: '1988-04-12',
    proofing_date: '2026-12-13', evidence: 'Photo ID and selfie',
    child_given_name: 'Mia', child_family_name: 'Rivera', relationship: 'Parent',
  },
  salts: vouch.elements.map(() => randomBytes(16).toString('base64')),
  device: { x: Buffer.from(x, 'base64url').toString('base64'), y: Buffer.from(y, 'base64url').toString('base64') },
  signed: '2026-12-13T11:58:00Z',
  validUntil: '2026-12-13T12:08:00Z',
};
const signed = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, issuer.privateKey, await signatureInput(sample, vouch));
const signature = Buffer.from(signed).toString('base64');
writeFileSync('src/proof/vouch.json', JSON.stringify({ testKey, sample: { ...sample, signature } }, null, 2) + '\n');
