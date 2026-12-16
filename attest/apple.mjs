import { createHash, createPublicKey, verify } from 'node:crypto';

import { decode } from '../signer/cbor.mjs';
import { refuse, trusted } from './chain.mjs';
import { children, extension, read } from './der.mjs';

const NONCE_EXTENSION = '1.2.840.113635.100.8.2';
const PRODUCTION = Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]);
const DEVELOPMENT = Buffer.from('appattestdevelop');

const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts.map((p) => Buffer.from(p)))).digest();

function authenticatorData(bytes) {
  const data = Buffer.from(bytes);
  if (data.length < 37) refuse('data_short', 'The authenticator data is too short.');
  return { rpIdHash: data.subarray(0, 32), flags: data[32], counter: data.readUInt32BE(33), rest: data.subarray(37), raw: data };
}

function point(publicKey) {
  const jwk = publicKey.export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
}

export function verifyAttestation({ attestation, keyId, clientDataHash, appId, roots, allowDevelopment = false, now = new Date() }) {
  let object;
  try {
    object = decode(attestation);
  } catch {
    refuse('attestation_unreadable', 'The attestation could not be read.');
  }
  if (!(object instanceof Map) || object.get('fmt') !== 'apple-appattest') refuse('attestation_format', 'This is not an App Attest attestation.');
  const statement = object.get('attStmt');
  const x5c = statement?.get?.('x5c');
  if (!Array.isArray(x5c) || x5c.length < 2) refuse('chain_missing', 'The attestation carries no certificates.');
  const chain = trusted(x5c, roots, now);
  const data = authenticatorData(object.get('authData'));

  const nonce = sha256(data.raw, clientDataHash);
  const held = extension(x5c[0], NONCE_EXTENSION);
  const inner = held ? children(children(read(held))[0])[0] : null;
  if (!inner || !Buffer.from(inner.value).equals(nonce)) refuse('nonce_mismatch', 'The attestation was made for a different request.');

  const key = Buffer.from(keyId);
  if (!sha256(point(chain[0].publicKey)).equals(key)) refuse('key_mismatch', 'The attestation is for a different key.');
  if (!data.rpIdHash.equals(sha256(Buffer.from(appId)))) refuse('app_mismatch', 'The attestation is for a different app.');
  if (data.counter !== 0) refuse('counter_nonzero', 'The attestation is not new.');

  const aaguid = data.rest.subarray(0, 16);
  const development = aaguid.equals(DEVELOPMENT);
  if (!aaguid.equals(PRODUCTION) && !(development && allowDevelopment)) refuse('environment', 'The attestation is not from a production build.');
  const length = data.rest.readUInt16BE(16);
  if (!data.rest.subarray(18, 18 + length).equals(key)) refuse('credential_mismatch', 'The attestation names a different key.');

  return { publicKey: chain[0].publicKey.export({ type: 'spki', format: 'pem' }), environment: development ? 'development' : 'production', receipt: statement.get('receipt') ?? null };
}

export function verifyAssertion({ assertion, clientData, publicKey, appId, counter = 0 }) {
  let object;
  try {
    object = decode(assertion);
  } catch {
    refuse('assertion_unreadable', 'The assertion could not be read.');
  }
  const signature = object?.get?.('signature');
  const raw = object?.get?.('authenticatorData');
  if (!signature || !raw) refuse('assertion_unreadable', 'The assertion could not be read.');
  const data = authenticatorData(raw);
  const nonce = sha256(data.raw, sha256(clientData));
  if (!verify('sha256', nonce, createPublicKey(publicKey), Buffer.from(signature))) refuse('signature_invalid', 'The assertion was not signed by the enrolled key.');
  if (!data.rpIdHash.equals(sha256(Buffer.from(appId)))) refuse('app_mismatch', 'The assertion is for a different app.');
  if (data.counter <= counter) refuse('counter_replayed', 'The assertion has been used before.');
  return { counter: data.counter };
}
