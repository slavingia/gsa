import { createHash, randomBytes } from 'node:crypto';

import * as android from './android.mjs';
import * as apple from './apple.mjs';
import { Refused, refuse } from './chain.mjs';

export const HEADER = 'x-login-app-attestation';
export const RESULT = 'X-Login-App-Attestation-Result';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest();

export function createAttestation({ apple: ios = null, android: droid = null, now = () => Date.now(), ttlMs = 300_000, skewSeconds = 300 } = {}) {
  const challenges = new Map();
  const keys = new Map();

  function check(header, request, expected) {
    if (!header.startsWith('v1.')) refuse('header_version', 'The attestation header is of a kind this server does not read.');
    let sent;
    try {
      sent = JSON.parse(Buffer.from(header.slice(3), 'base64url').toString('utf8'));
    } catch {
      refuse('header_unreadable', 'The attestation header could not be read.');
    }
    const clientData = Buffer.from(String(sent.client_data ?? ''), 'base64url');
    let claimed;
    try {
      claimed = JSON.parse(clientData.toString('utf8'));
    } catch {
      refuse('client_data_unreadable', 'The signed request could not be read.');
    }
    if (claimed.method !== request.method || claimed.path !== request.path) refuse('request_mismatch', 'The attestation is for a different request.');
    if (claimed.body_sha256 !== sha256(Buffer.from(request.body ?? '')).toString('hex')) refuse('body_mismatch', 'The request was changed after it was signed.');
    if (Math.abs(now() / 1000 - Number(claimed.iat)) > skewSeconds) refuse('stale', 'The attestation is too old.');
    if (expected !== undefined) {
      if (claimed.challenge !== expected) refuse('challenge_unknown', 'The challenge is not the one this request was given.');
    } else {
      const issued = challenges.get(claimed.challenge);
      if (!issued || issued < now()) refuse('challenge_unknown', 'The challenge is not one this server gave out, or it expired.');
      challenges.delete(claimed.challenge);
    }

    const id = `${sent.platform}:${sent.key_id}`;
    let key = keys.get(id);
    if (sent.platform === 'ios') {
      if (!ios) refuse('platform_unconfigured', 'This server is not set up to check iPhones.');
      if (!key) {
        if (!sent.attestation) refuse('not_enrolled', 'This key has not been attested.');
        const made = apple.verifyAttestation({ attestation: Buffer.from(sent.attestation, 'base64'), keyId: Buffer.from(sent.key_id, 'base64'), clientDataHash: sha256(clientData), appId: ios.appId, roots: ios.roots, allowDevelopment: ios.allowDevelopment, now: new Date(now()) });
        key = { publicKey: made.publicKey, counter: 0 };
        keys.set(id, key);
      }
      key.counter = apple.verifyAssertion({ assertion: Buffer.from(String(sent.assertion ?? ''), 'base64'), clientData, publicKey: key.publicKey, appId: ios.appId, counter: key.counter }).counter;
    } else if (sent.platform === 'android') {
      if (!droid) refuse('platform_unconfigured', 'This server is not set up to check Android phones.');
      if (!key) {
        if (!Array.isArray(sent.attestation)) refuse('not_enrolled', 'This key has not been attested.');
        const made = android.verifyKeyAttestation({ certificates: sent.attestation.map((c) => Buffer.from(c, 'base64')), challenge: sha256(clientData), roots: droid.roots, packageName: droid.packageName, signingDigests: droid.signingDigests, requireStrongBox: droid.requireStrongBox, now: new Date(now()) });
        if (made.keyId !== sent.key_id) refuse('key_mismatch', 'The attestation is for a different key.');
        key = { publicKey: made.publicKey, seen: new Set() };
        keys.set(id, key);
      }
      if (key.seen.has(sent.client_data)) refuse('replayed', 'The attestation has been used before.');
      android.verifySignature({ publicKey: key.publicKey, data: clientData, signature: Buffer.from(String(sent.assertion ?? ''), 'base64') });
      key.seen.add(sent.client_data);
    } else {
      refuse('platform_unknown', 'The attestation names no platform this server knows.');
    }
    return { platform: sent.platform, keyId: sent.key_id };
  }

  return {
    configured: Boolean(ios || droid),
    challenge({ platform = null, keyId = null } = {}) {
      const value = randomBytes(32).toString('base64url');
      challenges.set(value, now() + ttlMs);
      for (const [held, expires] of challenges) if (expires < now()) challenges.delete(held);
      return { challenge: value, expires_in: Math.floor(ttlMs / 1000), enrolled: keys.has(`${platform}:${keyId}`) };
    },
    verify(header, request, { challenge: expected } = {}) {
      if (!header) return { result: 'unverified', reason: 'no_header' };
      try {
        return { result: 'verified', ...check(String(header), request, expected) };
      } catch (error) {
        if (error instanceof Refused) return { result: 'rejected', reason: error.code };
        return { result: 'rejected', reason: 'unreadable' };
      }
    },
  };
}
