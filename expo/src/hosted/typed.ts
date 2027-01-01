// A filled-in form on its way to the agency that published its type. The record, the words that were signed and a
// fingerprint of the type are sealed together on this phone to a key only that agency holds.
import { sha256 } from '@noble/hashes/sha2.js';

import { b64u, open, seal, unb64u, type Jwk } from '../notify/envelope';
import { makeMe, STATE_KEYS, type Parcel } from './form';
import { applying, inLanguage, LANGUAGES, localDay, readRecord, signers, type Answers, type DocRef, type Form, type Language, type Plain } from './types';

export type AgencyId = 'va' | 'utah' | 'irs';
/** Who can publish a form here, and the public half of each one's key. America looks a key up by which app asked, never from what it sent. */
export const AGENCIES: Record<AgencyId, { short: string; full: string; key: Jwk }> = {
  va: { short: 'VA', full: 'Veterans Affairs', key: { kty: 'EC', crv: 'P-256', x: 'LZ0x5XmQRDV9mSXQOHyXOEBoeIczFpNIyWvLyEyLoJs', y: 'YDj5M0K2EsNSKLsootlearcz-CNfO30x6FeNCNZgtOU' } },
  utah: { short: 'Utah', full: 'Utah Workforce Services', key: STATE_KEYS.answers },
  irs: { short: 'the IRS', full: 'Internal Revenue Service', key: { kty: 'EC', crv: 'P-256', x: '2B9rx4jLSUJZ3kAhTapmoY1RCRwkdGiGq6ja9RA39Ag', y: 'HPpGhxQ_ijI-AkXSfUIAEX0dLVk1-JrdzgIMjuLvDs4' } },
};

/** What a person agrees to when the agency gave no words of its own. It is a promise about the record and no more. */
export const PLAIN_SIGN = 'I checked these answers and I’m sending them.';

/** The words this person reads and signs, in the language they read the form in. */
export const wordsFor = (form: Form, language: Language | null = null) => inLanguage(form, language).sign ?? PLAIN_SIGN;

/** A document on its way with a form: which question it answers, and the file itself. */
export type Attached = { path: string; type: string; data: string };
/** At most this much in all, because everything is sealed in one envelope. */
export const MAX_BYTES = 10_000_000;

export type Sent = { types: string; record: Plain; documents: Attached[]; signed: { words: string; at: string; /** The day on the phone, which `today` means in the form’s rules. */ on: string; /** Anyone else who signed the same record. */ also: Signer[]; /** What the form was read in, when it wasn't English. */ language?: Language } };
export type Signer = { who: string; name: string; at: string };
export const hex = (bytes: Uint8Array) => Array.from(sha256(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
export const fingerprint = (source: string) => b64u(sha256(new TextEncoder().encode(source)));

const context = (agency: AgencyId, { id, recipient, device }: Pick<Parcel, 'id' | 'recipient' | 'device'>) => ({ agency: `${agency}/typed-form`, recipient, reply: id, device });

export async function sealForm(agency: AgencyId, source: string, form: Form, record: Plain, documents: Attached[], now = Date.now(), also: Signer[] = [], language: Language | null = null): Promise<Parcel> {
  if (!canSend(form)) throw new Error('This form can’t be signed on a phone');
  const me = await makeMe();
  const head = { id: b64u(crypto.getRandomValues(new Uint8Array(12))), recipient: me.recipient, device: me.device };
  const body: Sent = { types: fingerprint(source), record, documents, signed: { words: wordsFor(form, language), at: new Date(now).toISOString(), on: localDay(now), also, ...(language ? { language } : {}) } };
  return { ...head, at: now, signer: me.sign.jwk, envelope: await seal({ body, context: context(agency, head), deviceJwk: AGENCIES[agency].key, signingKey: me.sign.privateKey }) };
}

/** A form that needs ink, a notary or an office can’t be sealed and sent. */
export const canSend = (form: Form) => form.finish === 'sealed';

/** The agency's side: opens it, and takes it only if it answers the type it published, in full and with nothing added. */
export async function openForm(agency: AgencyId, source: string, form: Form, parcel: Parcel, privateKey: Uint8Array): Promise<Sent & { answers: Answers }> {
  const sent = await open({ envelope: parcel.envelope, context: context(agency, parcel), privateKey, agencyJwk: parcel.signer }) as Sent;
  if (sent?.types !== fingerprint(source)) throw new Error('This answers another version of the form');
  const { language } = sent.signed ?? {};
  if (language !== undefined && (!Object.hasOwn(LANGUAGES, language) || !form.languages[language])) throw new Error('This form was not offered in that language');
  if (sent.signed?.words !== wordsFor(form, language)) throw new Error('Something else was signed');
  // The day can be one off from here, because of time zones, and no more.
  if (!/^\d{4}-\d\d-\d\d$/.test(sent.signed.on) || Math.abs(Date.parse(sent.signed.on) - Date.parse(sent.signed.at)) > 2 * 864e5) throw new Error('The day it was signed is wrong');
  const answers = readRecord(form, sent.record, sent.signed.on);
  if (!answers) throw new Error('This is not of the type that was published');
  // Everyone the form says has to sign did, and nobody else.
  const also = Array.isArray(sent.signed.also) ? sent.signed.also : [];
  const due = signers(form, answers, sent.signed.on);
  if (also.length !== due.length || !due.every((s, i) => also[i]?.who === s.who && also[i].name === s.name && !Number.isNaN(Date.parse(also[i].at)))) throw new Error('Someone who has to sign has not');
  // Each document question has its own file, the file is the one the signed record names, and nothing else came along.
  const wanted = applying(form.fields, answers, sent.signed.on).filter((f) => f.kind === 'document' && answers[f.path] !== null);
  const came = Array.isArray(sent.documents) ? sent.documents : [];
  if (came.length !== wanted.length || !wanted.every((f) => came.some((d) => d.path === f.path && hex(unb64u(d.data)) === (answers[f.path] as DocRef).sha256))) throw new Error('A document is missing or was changed');
  return { ...sent, answers };
}
