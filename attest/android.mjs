import { createHash, createPublicKey, verify } from 'node:crypto';

import { refuse, trusted } from './chain.mjs';
import { children, extension, integer, read, tagged } from './der.mjs';

const KEY_DESCRIPTION = '1.3.6.1.4.1.11129.2.1.17';
const LEVELS = ['software', 'trusted_environment', 'strongbox'];
const BOOT = ['verified', 'self_signed', 'unverified', 'failed'];

export function keyDescription(certificateDer) {
  const held = extension(certificateDer, KEY_DESCRIPTION);
  if (!held) refuse('description_missing', 'The key carries no attestation.');
  const [version, level, , keymintLevel, challenge, , software, hardware] = children(read(held));
  const softwareList = children(software);
  const hardwareList = children(hardware);
  const application = tagged(softwareList, 709) ?? tagged(hardwareList, 709);
  let packages = [];
  let digests = [];
  if (application) {
    const [names, signatures] = children(read(children(application)[0].value));
    packages = children(names).map((entry) => children(entry)[0].value.toString('utf8'));
    digests = signatures ? children(signatures).map((d) => d.value.toString('hex')) : [];
  }
  const root = tagged(hardwareList, 704);
  let boot = null;
  if (root) {
    const [, locked, state] = children(children(root)[0]);
    boot = { locked: locked.value[0] !== 0, state: BOOT[integer(state)] ?? 'unknown' };
  }
  return { version: integer(version), level: LEVELS[integer(level)] ?? 'unknown', keymintLevel: LEVELS[integer(keymintLevel)] ?? 'unknown', challenge: Buffer.from(challenge.value), packages, digests, boot };
}

export function verifyKeyAttestation({ certificates, challenge, roots, packageName, signingDigests, requireStrongBox = false, now = new Date() }) {
  const chain = trusted(certificates, roots, now);
  const description = keyDescription(certificates[0]);
  if (!description.challenge.equals(Buffer.from(challenge))) refuse('challenge_mismatch', 'The key was made for a different request.');
  if (description.level === 'software' || description.keymintLevel === 'software') refuse('software_key', 'The key is not kept in the phone’s secure hardware.');
  if (requireStrongBox && description.level !== 'strongbox') refuse('not_strongbox', 'The key is not in a StrongBox.');
  if (!description.boot || !description.boot.locked || description.boot.state !== 'verified') refuse('boot_unverified', 'The phone’s software could not be verified.');
  if (!description.packages.includes(packageName)) refuse('app_mismatch', 'The key belongs to a different app.');
  const wanted = signingDigests.map((d) => d.toLowerCase().replace(/:/g, ''));
  if (!description.digests.some((d) => wanted.includes(d))) refuse('signer_mismatch', 'The app was signed by someone else.');
  const publicKey = chain[0].publicKey;
  return { publicKey: publicKey.export({ type: 'spki', format: 'pem' }), keyId: createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('base64'), level: description.level };
}

export function verifySignature({ publicKey, data, signature }) {
  if (!verify('sha256', Buffer.from(data), createPublicKey(publicKey), Buffer.from(signature))) refuse('signature_invalid', 'The request was not signed by the enrolled key.');
  return true;
}
