import { check, problems, say, trimmed } from './schema.mjs';

export const SUBMISSION = 'login-submission/1';

const text = new TextEncoder();
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function digest(value) {
  return b64u(await crypto.subtle.digest('SHA-256', text.encode(canonical(value))));
}

export function publicJwk({ kty, crv, x, y }) {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string' || unb64u(x).length !== 32 || unb64u(y).length !== 32) throw new Error('Not a P-256 public key');
  return { kty, crv, x, y };
}

export function published(form) {
  const { submit, ...rest } = form;
  return rest;
}

export const schemaDigest = (form) => digest(published(form));

export async function makeHolder() {
  const pair = await crypto.subtle.generateKey(ECDSA, false, ['sign']);
  return { privateKey: pair.privateKey, jwk: publicJwk(await crypto.subtle.exportKey('jwk', pair.publicKey)) };
}

export async function makeAgency() {
  const box = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']);
  const pen = await crypto.subtle.generateKey(ECDSA, false, ['sign']);
  return {
    open: box.privateKey,
    sign: pen.privateKey,
    key: publicJwk(await crypto.subtle.exportKey('jwk', box.publicKey)),
    receipt: publicJwk(await crypto.subtle.exportKey('jwk', pen.publicKey)),
  };
}

const about = (form) => [SUBMISSION, form.id, form.version].join('\n');

async function contentKey(secret, salt, info, usage) {
  const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: text.encode(info) }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export async function prepare({ form, answers, origins, holder, subject, language = 'en', now = new Date() }) {
  const kept = trimmed(form, answers);
  const statement = {
    format: SUBMISSION,
    form: form.id,
    version: form.version,
    schema: await schemaDigest(form),
    subject,
    answers: kept,
    origins: Object.fromEntries(Object.keys(kept).map((key) => [key, origins[key] ?? 'answered'])),
    declared: say(form.sign.statement, language),
    language,
    signedAt: now.toISOString(),
    holder: holder.jwk,
  };
  const signature = b64u(await crypto.subtle.sign(SIGN, holder.privateKey, text.encode(canonical(statement))));
  return { statement, signature };
}

export async function seal(form, signed) {
  const info = about(form);
  const agency = await crypto.subtle.importKey('jwk', publicJwk(form.submit.key), ECDH, false, []);
  const once = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: agency }, once.privateKey, 256);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await contentKey(secret, salt, info, 'encrypt');
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(info) }, key, text.encode(JSON.stringify(signed)));
  return { v: 1, form: form.id, version: form.version, epk: b64u(await crypto.subtle.exportKey('raw', once.publicKey)), salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
}

export class Refused extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export async function receive({ form, envelope, agency, number, now = new Date(), seen }) {
  if (envelope?.v !== 1 || envelope.form !== form.id) throw new Refused('wrong_form', 'This is not a submission for this form');
  if (envelope.version !== form.version) throw new Refused('old_version', 'This form has changed since it was filled in');
  const info = about(form);
  let signed;
  try {
    const once = await crypto.subtle.importKey('raw', unb64u(envelope.epk), ECDH, false, []);
    const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: once }, agency.open, 256);
    const key = await contentKey(secret, unb64u(envelope.salt), info, 'decrypt');
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(envelope.iv), additionalData: text.encode(info) }, key, unb64u(envelope.ct));
    signed = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new Refused('unreadable', 'This was not sealed for this agency');
  }
  const { statement, signature } = signed ?? {};
  if (statement?.format !== SUBMISSION || statement.form !== form.id || statement.version !== form.version) throw new Refused('wrong_form', 'The signed answers are for another form');
  if (statement.schema !== (await schemaDigest(form))) throw new Refused('schema_changed', 'The questions answered are not the questions published');
  let good = false;
  try {
    const holder = await crypto.subtle.importKey('jwk', publicJwk(statement.holder), ECDSA, false, ['verify']);
    good = await crypto.subtle.verify(SIGN, holder, unb64u(signature), text.encode(canonical(statement)));
  } catch {}
  if (!good) throw new Refused('bad_signature', 'The signature does not match the answers');
  const age = now.getTime() - Date.parse(statement.signedAt);
  if (!(age > -300000 && age < 900000)) throw new Refused('stale', 'These answers were signed too long ago');
  if (typeof statement.subject !== 'string' || !statement.subject) throw new Refused('no_subject', 'The submission names no one');
  const found = problems(form, statement.answers ?? {}, statement.origins ?? {});
  if (Object.keys(found).length) throw new Refused('invalid_answers', `Answers were refused: ${Object.entries(found).map(([key, why]) => `${key} ${why}`).join(', ')}`);
  const of = await digest(statement);
  if (seen?.has(of)) throw new Refused('duplicate', 'This was already received');
  seen?.add(of);
  const receipt = { format: 'login-receipt/1', form: form.id, version: form.version, digest: of, number, receivedAt: now.toISOString() };
  return { statement, receipt: { ...receipt, sig: b64u(await crypto.subtle.sign(SIGN, agency.sign, text.encode(canonical(receipt)))) } };
}

export async function acknowledged({ form, signed, receipt }) {
  if (receipt?.format !== 'login-receipt/1' || receipt.form !== form.id || receipt.version !== form.version) return false;
  if (receipt.digest !== (await digest(signed.statement))) return false;
  const { sig, ...rest } = receipt;
  try {
    const key = await crypto.subtle.importKey('jwk', publicJwk(form.submit.receipt), ECDSA, false, ['verify']);
    return await crypto.subtle.verify(SIGN, key, unb64u(sig), text.encode(canonical(rest)));
  } catch {
    return false;
  }
}

export function usable(form, today) {
  const found = check(form, { today });
  if (found.length) return found;
  try {
    publicJwk(form.submit.key);
    publicJwk(form.submit.receipt);
  } catch {
    return ['submit.key and submit.receipt must be the agency’s P-256 public keys'];
  }
  return [];
}
