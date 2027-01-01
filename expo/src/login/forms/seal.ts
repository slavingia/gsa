import { sha256 } from '@noble/hashes/sha2.js';

import { localDay, type Language, type Plain } from '../../hosted/types';
import { b64u, makeDeviceKey, makeDeviceSigner, open, seal, type Envelope, type Jwk } from '../../notify/envelope';
import { ServerError, utf8 } from '../wire';
import type { AgencyKey, Letter, Reference, Started } from './client';
import { F } from './words';

/** A key this phone made for one form: the half that stays and the half that goes. */
export type Keys = { privateKey: Uint8Array; jwk: Jwk };
/** Everything needed later to read what an agency writes about one form, and to answer it. Nothing in it is an answer. */
export type Kept = { id: string; issuer: string; subject: string; at: string; /** The keys the agency had when this was sent. */ signers: Record<string, Jwk>; open: Keys; sign: Keys };
export type Parcel = { started: string; device: Jwk; envelopes: Record<string, Envelope> };
export type Word = { kind: 'note'; text: string } | { kind: 'question'; ask: string; replies: string[] } | { kind: 'decision'; allowed: boolean; why: string } | { kind: 'reply'; about: string; text: string } | { kind: 'unknown' };

/** RFC 7638. The server knows this phone by the thumbprint of the key that signs. */
export const thumbprint = ({ crv, kty, x, y }: Jwk) => b64u(sha256(utf8(JSON.stringify({ crv, kty, x, y }))));

/** New keys for each form, so two agencies, or two forms, can't tell that they came from one phone. */
export async function keysFor(started: Started, now = Date.now()): Promise<Kept> {
  const [forOpening, forSigning] = [await makeDeviceKey(), await makeDeviceSigner()];
  return { id: started.id, issuer: started.issuer, subject: started.subject, at: new Date(now).toISOString(), signers: Object.fromEntries(started.keys.map((key) => [key.kid, key.sign])), open: forOpening, sign: forSigning };
}

const upTo = (kept: Kept, about: string) => ({ agency: kept.issuer, recipient: kept.subject, reply: about, device: thumbprint(kept.sign.jwk) });
const downFrom = (kept: Kept, letter: string) => ({ agency: kept.issuer, recipient: kept.subject, category: 'status', template: `form/${kept.id}/${letter}`, device: thumbprint(kept.sign.jwk) });

async function toEach(keys: AgencyKey[], body: unknown, context: ReturnType<typeof upTo>, kept: Kept) {
  const envelopes: Record<string, Envelope> = {};
  for (const key of keys) envelopes[key.kid] = await seal({ body, context, deviceJwk: key.seal, signingKey: kept.sign.privateKey });
  return envelopes;
}

/**
 * The answers, sealed to each of the agency's keys and signed by this phone. The key for writing back goes inside, so
 * the server that carries this can't put another in its place.
 */
export async function pack({ started, kept, record, words, language, now = Date.now() }: { started: Started; kept: Kept; record: Plain; words: string; language?: Language; now?: number }): Promise<Parcel> {
  const { id, version, digest }: Reference = started.form;
  const body = { types: digest, record, documents: [], signed: { words, at: new Date(now).toISOString(), on: localDay(now), also: [], ...(language ? { language } : {}) }, back: kept.open.jwk };
  return { started: started.id, device: kept.sign.jwk, envelopes: await toEach(started.keys, body, upTo(kept, `form/${id}/${version}/${started.id}`), kept) };
}

/** The server takes each envelope up to `most` bytes of JSON. */
export const fitsIn = (parcel: Parcel, most: number) => !most || Object.values(parcel.envelopes).every((envelope) => JSON.stringify(envelope).length <= most);

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** What an envelope held, as one of the things this app can show. Anything else is said to be unknown and never guessed at. */
export function wordIn(body: unknown): Word {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (b.kind === 'note' && text(b.text)) return { kind: 'note', text: text(b.text) };
  if (b.kind === 'question' && text(b.ask)) return { kind: 'question', ask: text(b.ask), replies: Array.isArray(b.replies) ? b.replies.map(text).filter(Boolean) : [] };
  if (b.kind === 'decision' && typeof b.allowed === 'boolean') return { kind: 'decision', allowed: b.allowed, why: text(b.why) };
  if (b.kind === 'reply' && text(b.text)) return { kind: 'reply', about: text(b.about), text: text(b.text) };
  return { kind: 'unknown' };
}

/** Opens a letter only if a key the agency had at the start signed it, for this person, this form and this phone. */
export async function openLetter(kept: Kept, { id, signedBy, envelope }: Omit<Letter, 'at'>): Promise<Word> {
  const signer = signedBy === kept.id ? kept.sign.jwk : Object.hasOwn(kept.signers, signedBy) ? kept.signers[signedBy] : null;
  if (!signer) throw new ServerError('unknown_key', F.failed.other);
  return wordIn(await open({ envelope, context: downFrom(kept, id), privateKey: kept.open.privateKey, agencyJwk: signer }));
}

/** An answer to a letter, sealed to the keys the agency has now, and a copy sealed to this phone so the thread reads whole. */
export async function packReply(kept: Kept, keys: AgencyKey[], id: string, about: string, said: string) {
  const body = { kind: 'reply', about, text: said };
  return { envelopes: await toEach(keys, body, upTo(kept, `form/${kept.id}/${id}`), kept), copy: { id, signedBy: kept.id, envelope: await seal({ body, context: downFrom(kept, id), deviceJwk: kept.open.jwk, signingKey: kept.sign.privateKey }) } };
}

export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
