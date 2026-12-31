// What the backup form keeps, and how. The form can write a claim and cannot read one back: each is sealed to a public
// key whose private half the state holds somewhere else, so whoever breaks into the form finds no names in what it kept.
import { constants, createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, generateKeyPairSync, privateDecrypt, publicEncrypt, randomBytes, randomInt, sign, verify } from 'node:crypto';

export const REASONS = { laid_off: 'Laid off, or hours cut', let_go: 'Let go', quit: 'I quit' };
const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
// No letter or number that is easy to mistake for another when it is read over the phone.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const pem = { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } };

/** `reading` stays with the state, off the form's server. `writing` is what the form's server holds. */
export function makeKeys() {
  const seal = generateKeyPairSync('rsa', { modulusLength: 3072, ...pem });
  const stamp = generateKeyPairSync('ed25519', pem);
  return { reading: { open: seal.privateKey, stamp: stamp.publicKey }, writing: { seal: seal.publicKey, stamp: stamp.privateKey } };
}

export function receiptCode() {
  const code = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

// What stays readable: the receipt, the time and whether an ID was checked. The seal and the stamp both cover it.
const plain = ({ receipt, at, checked }) => JSON.stringify([1, receipt, at, checked]);
const stamped = (record) => Buffer.from(`${plain(record)}.${record.key}.${record.iv}.${record.body}`);

export function sealClaim(claim, { at, checked }, writing) {
  const head = { receipt: receiptCode(), at: new Date(at).toISOString(), checked };
  const secret = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret, iv).setAAD(Buffer.from(plain(head)));
  const body = Buffer.concat([cipher.update(JSON.stringify(claim)), cipher.final(), cipher.getAuthTag()]);
  const record = { ...head, key: publicEncrypt({ key: createPublicKey(writing.seal), ...OAEP }, secret).toString('base64url'), iv: iv.toString('base64url'), body: body.toString('base64url') };
  return { ...record, stamp: sign(null, stamped(record), createPrivateKey(writing.stamp)).toString('base64url') };
}

/** For the state, once its own system is back. Throws on a record that anyone has changed. */
export function openClaim(record, reading) {
  if (!verify(null, stamped(record), createPublicKey(reading.stamp), Buffer.from(record.stamp, 'base64url'))) throw new Error('This record was changed, or did not come from the form');
  const secret = privateDecrypt({ key: createPrivateKey(reading.open), ...OAEP }, Buffer.from(record.key, 'base64url'));
  const body = Buffer.from(record.body, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', secret, Buffer.from(record.iv, 'base64url')).setAAD(Buffer.from(plain(record)));
  decipher.setAuthTag(body.subarray(-16));
  const claim = JSON.parse(Buffer.concat([decipher.update(body.subarray(0, -16)), decipher.final()]).toString());
  return { receipt: record.receipt, at: record.at, checked: record.checked, ...claim };
}

/** Oldest first. Someone who filed twice with a checked ID keeps the first date, and the later claim says so. */
export function openAll(lines, reading) {
  const claims = [];
  const refused = [];
  for (const [i, line] of lines.entries()) {
    try {
      claims.push(openClaim(JSON.parse(line), reading));
    } catch (e) {
      refused.push({ line: i + 1, why: e.message });
    }
  }
  claims.sort((a, b) => a.at.localeCompare(b.at));
  const first = new Map();
  for (const claim of claims) {
    if (!claim.sub) continue;
    if (first.has(claim.sub)) claim.after = first.get(claim.sub);
    else first.set(claim.sub, claim.receipt);
  }
  return { claims, refused };
}

const text = (value, max) => (typeof value === 'string' ? value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : '').slice(0, max + 1);

/** Reads the form. Takes only the fields it knows. Returns the claim, or what to fix. */
export function readForm(fields, { now, checked }) {
  const claim = { employer: text(fields.get('employer'), 120), last: text(fields.get('last'), 10), why: text(fields.get('why'), 20), reach: text(fields.get('reach'), 120) };
  if (!checked) claim.name = text(fields.get('name'), 120);
  const wrong = {};
  if (!checked && (!claim.name || claim.name.length > 120)) wrong.name = 'Enter your full name.';
  if (!claim.employer || claim.employer.length > 120) wrong.employer = 'Enter the name of your last employer.';
  const day = /^\d{4}-\d\d-\d\d$/.test(claim.last) ? Date.parse(`${claim.last}T12:00:00Z`) : NaN;
  const real = Number.isFinite(day) && new Date(day).toISOString().startsWith(claim.last);
  if (!real || day > now + 31 * 86_400_000 || day < now - 731 * 86_400_000) wrong.last = 'Enter a date in the last two years.';
  if (!Object.hasOwn(REASONS, claim.why)) wrong.why = 'Choose one.';
  if (!claim.reach || claim.reach.length > 120) wrong.reach = 'Enter a phone number, email or mailing address.';
  return { claim, wrong: Object.keys(wrong).length ? wrong : null };
}
