import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { marriage } from '../src/proof/marriage.ts';
import { signatureInput } from '../src/proof/mdl.ts';

const keys = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const issuer = await keys();
const { publicKey } = await keys();
const { x, y } = await crypto.subtle.exportKey('jwk', publicKey);
const testKey = await crypto.subtle.exportKey('jwk', issuer.publicKey);
const sample = {
  fields: {
    given_name: 'Jordan', family_name: 'Rivera', spouse_given_name: 'Alex', spouse_family_name: 'Rivera',
    marriage_date: '2014-06-14', issuing_county: 'Utah', record_number: '2014-004182',
  },
  salts: marriage.elements.map(() => randomBytes(16).toString('base64')),
  device: { x: Buffer.from(x, 'base64url').toString('base64'), y: Buffer.from(y, 'base64url').toString('base64') },
  signed: '2026-12-01T00:00:00Z',
  validUntil: '2027-12-01T00:00:00Z',
};
const signed = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, issuer.privateKey, await signatureInput(sample, marriage));
const signature = Buffer.from(signed).toString('base64');
writeFileSync('src/proof/marriage.json', JSON.stringify({ testKey, sample: { ...sample, signature } }, null, 2) + '\n');
