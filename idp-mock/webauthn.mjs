import { createHash, createPublicKey, verify } from 'node:crypto';

import { verifyKeyAttestation } from '../attest/android.mjs';
import { decode } from '../signer/cbor.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest();
const bytes = (text) => Buffer.from(String(text ?? ''), 'base64');

export class WebauthnError extends Error {}

const stop = (message) => {
  throw new WebauthnError(message);
};

function clientData(encoded, type, challenge, origins) {
  let data;
  try {
    data = JSON.parse(bytes(encoded).toString('utf8'));
  } catch {
    stop('The response could not be read.');
  }
  if (data.type !== type) stop('The response is of the wrong kind.');
  if (data.challenge !== challenge) stop('The response was for a different request.');
  if (!origins.includes(data.origin)) stop('The response was made for another address.');
  return data;
}

function authenticatorData(raw, origin) {
  if (raw.length < 37) stop('The authenticator data is too short.');
  if (!raw.subarray(0, 32).equals(sha256(Buffer.from(new URL(origin).hostname)))) stop('The response was made for another site.');
  const flags = raw[32];
  if (!(flags & 0x01)) stop('Nobody was present.');
  return { flags, counter: raw.readUInt32BE(33), rest: raw.subarray(37) };
}

export function readRegistration({ attestation_object, client_data_json, challenge, origins, android = null, now = new Date() }) {
  const client = clientData(client_data_json, 'webauthn.create', challenge, origins);
  let object;
  try {
    object = decode(bytes(attestation_object));
  } catch {
    stop('The attestation could not be read.');
  }
  const raw = Buffer.from(object.get('authData') ?? []);
  const data = authenticatorData(raw, client.origin);
  if (!(data.flags & 0x40)) stop('The response carries no key.');
  const length = data.rest.readUInt16BE(16);
  const id = data.rest.subarray(18, 18 + length);
  let cose;
  try {
    cose = decode(data.rest.subarray(18 + length));
  } catch {
    stop('The key could not be read.');
  }
  if (cose.get(1) !== 2 || cose.get(3) !== -7 || cose.get(-1) !== 1) stop('Only P-256 keys are accepted.');
  const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: Buffer.from(cose.get(-2)).toString('base64url'), y: Buffer.from(cose.get(-3)).toString('base64url') } });
  const format = object.get('fmt');
  const statement = object.get('attStmt');
  let attestation = 'none';
  if (format === 'android-key') {
    const certificates = (statement.get('x5c') ?? []).map((c) => Buffer.from(c));
    const signedOver = Buffer.concat([raw, sha256(bytes(client_data_json))]);
    if (!certificates.length) stop('The attestation carries no certificates.');
    if (!android) attestation = 'android-key, not checked';
    else {
      const made = verifyKeyAttestation({ certificates, challenge: sha256(bytes(client_data_json)), roots: android.roots, packageName: android.packageName, signingDigests: android.signingDigests, now });
      if (!createPublicKey(made.publicKey).equals(publicKey)) stop('The attestation is for a different key.');
      if (!verify('sha256', signedOver, publicKey, Buffer.from(statement.get('sig') ?? []))) stop('The attestation was not signed by the key.');
      attestation = `android-key, ${made.level}`;
    }
  } else if (format !== 'none') {
    attestation = `${format}, not checked`;
  }
  return {
    id: id.toString('base64'),
    publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
    flags: { userVerified: !!(data.flags & 0x04), backupEligible: !!(data.flags & 0x08), backedUp: !!(data.flags & 0x10) },
    attestation,
  };
}

export function checkAssertion({ authenticator_data, client_data_json, signature, challenge, origins, publicKey }) {
  const client = clientData(client_data_json, 'webauthn.get', challenge, origins);
  const raw = bytes(authenticator_data);
  const data = authenticatorData(raw, client.origin);
  if (!verify('sha256', Buffer.concat([raw, sha256(bytes(client_data_json))]), createPublicKey(publicKey), bytes(signature))) stop('The signature did not match the key on file.');
  return { userVerified: !!(data.flags & 0x04) };
}
