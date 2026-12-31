// A state's own form, filled in inside America, so the state hosts no website for it. The answers are sealed on this
// phone to a key only the state holds, in the envelope a person's answer to a notice already uses (notify/envelope.ts),
// and what the state writes back is sealed to this phone the same way. America carries both and can read neither.
import { b64u, makeDeviceKey, makeDeviceSigner, open, seal, type Envelope, type Jwk } from '../notify/envelope';

export const STATE = 'utah-dws';
/** Utah's public halves, from a sample pair. The private halves are in utah/desk-keys.ts and never in America's build. */
export const STATE_KEYS = {
  answers: { kty: 'EC', crv: 'P-256', x: 'nq8nEt-FISC3b1ygH_Hr7YCcbHyIZ_78eFgZtti8wRU', y: '9zHmSEiuFy-2b04_BGLmN6mxiDdH_xbKJNWQN6r82w4' },
  words: { kty: 'EC', crv: 'P-256', x: 'EAJ5yBxQWI8MRN5_AHgXb481hikwUbTupoKEKSaJtM8', y: 'aXdHvU2yz1OZx4XKA66RuKnhBmTjUmnFaGFX4RdxklY' },
} satisfies Record<string, Jwk>;

export type QuestionId = 'worked' | 'pay' | 'able' | 'refused' | 'search';
export type Answers = Partial<Record<QuestionId, string>>;
/** Utah's weekly claim, from its Claimant Guide. `look` is the answer a claims worker needs to look at. */
export const QUESTIONS: { id: QuestionId; ask: string; short: string; choices: string[]; look?: string; when?: (a: Answers) => boolean }[] = [
  { id: 'worked', ask: 'Did you work or attend paid training?', short: 'Worked or paid training', choices: ['No', 'Yes'], look: 'Yes' },
  { id: 'pay', ask: 'How much did you earn, before taxes?', short: 'Earned before taxes', choices: ['$180', '$420'], when: (a) => a.worked === 'Yes' },
  { id: 'able', ask: 'Were you able and available for full-time work?', short: 'Able and available', choices: ['Yes', 'No'], look: 'No' },
  { id: 'refused', ask: 'Did you turn down any work?', short: 'Turned down work', choices: ['No', 'Yes'], look: 'Yes' },
  { id: 'search', ask: 'How many new employers did you contact?', short: 'New employers contacted', choices: ['Four or more', 'Fewer than four'], look: 'Fewer than four' },
];
export const asked = (answers: Answers) => QUESTIONS.filter((q) => !q.when || q.when(answers));
export const whole = (answers: Answers) => asked(answers).every((q) => q.choices.includes(answers[q.id] ?? ''));

/** The Sunday-to-Saturday week that ended last, which is the one a person files for. */
export function lastWeek(now: Date) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 1);
  const begin = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
  const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return `${day(begin)} to ${day(end)}`;
}

type Keys = Awaited<ReturnType<typeof makeDeviceKey>>;
/** This phone's side: a name for this state alone, and two keys that stay on it. */
export type Me = { recipient: string; device: string; open: Keys; sign: Keys };
const random = () => b64u(crypto.getRandomValues(new Uint8Array(12)));
export const makeMe = async (): Promise<Me> => ({ recipient: random(), device: random(), open: await makeDeviceKey(), sign: await makeDeviceSigner() });

/** What a person sends: a week's answers, or a reply to a question the state asked about them. */
export type Said = { kind: 'claim'; name: string; week: string; answers: Answers; back: Jwk } | { kind: 'reply'; about: string; text: string };
/** What the state writes back. */
export type Word = { kind: 'question'; about: string; ask: string; replies: string[] } | { kind: 'decision'; about: string; allowed: boolean; why: string | null };
/** All that America carries. It can see that something was sent, when, and by which made-up name. Not a word of it. */
export type Parcel = { id: string; at: number; recipient: string; device: string; signer: Jwk; envelope: Envelope };

const from = ({ id, recipient, device }: Pick<Parcel, 'id' | 'recipient' | 'device'>) => ({ agency: STATE, recipient, reply: id, device });
const to = ({ recipient, device }: Pick<Parcel, 'recipient' | 'device'>) => ({ agency: STATE, recipient, category: 'status', template: 'weekly-claim', device });

export async function sealSaid(said: Said, me: Me, now = Date.now()): Promise<Parcel> {
  const head = { id: random(), recipient: me.recipient, device: me.device };
  return { ...head, at: now, signer: me.sign.jwk, envelope: await seal({ body: said, context: from(head), deviceJwk: STATE_KEYS.answers, signingKey: me.sign.privateKey }) };
}
export const openSaid = (parcel: Parcel, privateKey: Uint8Array) => open({ envelope: parcel.envelope, context: from(parcel), privateKey, agencyJwk: parcel.signer }) as Promise<Said>;

export const sealWord = (word: Word, parcel: Parcel, back: Jwk, signingKey: Uint8Array) => seal({ body: word, context: to(parcel), deviceJwk: back, signingKey });
export const openWord = (envelope: Envelope, me: Me) => open({ envelope, context: to(me), privateKey: me.open.privateKey, agencyJwk: STATE_KEYS.words }) as Promise<Word>;
