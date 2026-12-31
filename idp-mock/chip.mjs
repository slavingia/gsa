import { constants, createHash, createPublicKey, publicEncrypt, timingSafeEqual, verify } from 'node:crypto';

// The mock's checks of a passport chip read, shared by the website hand-off (rails.mjs) and an agency employee's
// read of someone else's passport (verifier.mjs). The hashes, the chip's own signature over the nonce and the copy
// checks are checked; the document signer's chain is not ("passive_authentication: not_checked").
export const DIGESTS = ['sha1', 'sha224', 'sha256', 'sha384', 'sha512'];
export const VOUCHED = ['Chip Authentication', 'Chip Authentication mapping'];

const BOUND = 'login-passport-chip-active-authentication-v1:';
const TRAILERS = { 0x33: 'sha1', 0x34: 'sha256', 0x35: 'sha512', 0x36: 'sha384', 0x38: 'sha224' };


export function chipSigned(dg15, signature, nonce) {
  if (typeof signature !== 'string' || !signature) return false;
  try {
    const sent = Buffer.from(signature, 'base64');
    const challenge = createHash('sha256').update(`${BOUND}${nonce}`, 'latin1').digest().subarray(0, 8);
    const long = dg15[1] & 0x80 ? 2 + (dg15[1] & 0x7f) : 2;
    const key = createPublicKey({ key: dg15.subarray(long), format: 'der', type: 'spki' });
    if (key.asymmetricKeyType === 'ec') return DIGESTS.some((digest) => verify(digest, challenge, { key, dsaEncoding: 'ieee-p1363' }, sent));
    if (key.asymmetricKeyType !== 'rsa') return false;
    const direct = publicEncrypt({ key, padding: constants.RSA_NO_PADDING }, sent);
    const modulus = BigInt(`0x${Buffer.from(key.export({ format: 'jwk' }).n, 'base64url').toString('hex')}`);
    const other = Buffer.from((modulus - BigInt(`0x${direct.toString('hex')}`)).toString(16).padStart(direct.length * 2, '0'), 'hex');
    return [direct, other].some((opened) => {
      const last = opened[opened.length - 1];
      const digest = last === 0xbc ? 'sha1' : last === 0xcc ? TRAILERS[opened[opened.length - 2]] : null;
      if (!digest || opened[0] !== 0x6a) return false;
      const size = createHash(digest).digest().length;
      const end = opened.length - (last === 0xbc ? 1 : 2);
      return timingSafeEqual(opened.subarray(end - size, end), createHash(digest).update(opened.subarray(1, end - size)).update(challenge).digest());
    });
  } catch {
    return false;
  }
}

export function passportClaims(dg1) {
  const at = dg1.indexOf(Buffer.from([0x5f, 0x1f]));
  if (at < 0) return null;
  const length = dg1[at + 2];
  const zone = dg1.subarray(at + 3, at + 3 + length).toString('latin1');
  if (zone.length !== 88 || zone[0] !== 'P') return null;
  const [family, given = ''] = zone.slice(5, 44).split('<<');
  const clean = (part) => part.replace(/</g, ' ').trim();
  const date = (yymmdd, future) => {
    const year = Number(yymmdd.slice(0, 2));
    const century = future || year <= new Date().getUTCFullYear() % 100 ? 2000 : 1900;
    return `${century + year}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
  };
  return { given_name: clean(given), family_name: clean(family), birthdate: date(zone.slice(57, 63), false), document_expires: date(zone.slice(65, 71), true), issuing_state: zone.slice(2, 5) };
}


/**
 * The refusal code for a chip read, or null with what it says. `portrait` asks for data group 2; `withoutCopyCheck`
 * accepts a chip that offers no way to tell it from a copy.
 */
export function checkChipRead(body, nonce, { portrait = false, withoutCopyCheck = false, now = Date.now() } = {}) {
  const sod = Buffer.from(String(body?.sod ?? ''), 'base64');
  const groups = Object.entries(body?.data_groups ?? {}).map(([number, value]) => [number, Buffer.from(String(value), 'base64')]);
  const dg1 = groups.find(([number]) => number === '1')?.[1];
  if (!sod.length || !groups.length || sod.length > 32 * 1024 || groups.some(([number, bytes]) => !/^([1-9]|1[0-6])$/.test(number) || bytes.length > 256 * 1024)) return { error: 'malformed' };
  if (!dg1) return { error: 'data_group_missing' };
  if (portrait && !groups.some(([number]) => number === '2')) return { error: 'portrait_missing' };
  if (!groups.every(([, bytes]) => DIGESTS.some((d) => sod.includes(createHash(d).update(bytes).digest())))) return { error: 'data_group_hash' };
  const claims = passportClaims(dg1);
  if (!claims) return { error: 'unsupported_document' };
  if (new Date(`${claims.document_expires}T23:59:59Z`).getTime() < now) return { error: 'expired_document' };
  const dg15 = groups.find(([number]) => number === '15')?.[1];
  if (dg15 && !chipSigned(dg15, body?.active_authentication?.signature, nonce)) return { error: 'active_authentication' };
  const vouched = (body?.device?.clone_checks ?? []).filter((c) => VOUCHED.includes(c?.method));
  if (!vouched.every((c) => c.ok === true)) return { error: 'clone_check' };
  if (groups.some(([number]) => number === '14') && !vouched.length) return { error: 'clone_check' };
  if (!dg15 && !vouched.length && !withoutCopyCheck) return { error: 'copy_check_unavailable' };
  return { error: null, claims, dg2: groups.find(([number]) => number === '2')?.[1] ?? null };
}
