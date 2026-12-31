// The acted claims desk: what a claims worker at the state sees. It opens each parcel with Utah's own key, on Utah's
// side, and tells America to let go of its copy. A question or a decision goes back sealed to the person's phone.
// The desk keeps no wages and pays nobody: those stay in the state's own systems.
import { useSyncExternalStore } from 'react';

import { tellApp } from '../src/apps/phone';
import { asked, lastWeek, makeMe, openSaid, sealSaid, sealWord, type Answers, type Parcel, type Said, type Word } from '../src/hosted/form';
import { unb64u } from '../src/notify/envelope';
import { ANSWERS_KEY, WORDS_KEY } from './desk-keys';

type Claim = Extract<Said, { kind: 'claim' }>;
export type Item = { parcel: Parcel; claim: Claim; question: { ask: string; reply: string | null } | null; decision: { allowed: boolean; why: string | null } | null; sample: boolean };
type State = { showing: boolean; items: Item[]; open: string | null; failed: number };

let state: State = { showing: false, items: [], open: null, failed: 0 };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const get = () => state;
export const useDesk = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, get, get);

const NO_WORK: Answers = { worked: 'No', able: 'Yes', refused: 'No', search: 'Four or more' };
/** Two more people in the queue. Their claims are samples, sealed and opened like any other. */
const SAMPLES: [string, Answers][] = [['Casey Morgan', NO_WORK], ['Maya Tran', { ...NO_WORK, refused: 'Yes' }]];

async function sampleItems(): Promise<Item[]> {
  return Promise.all(SAMPLES.map(async ([name, answers], i) => {
    const me = await makeMe();
    const parcel = await sealSaid({ kind: 'claim', name, week: lastWeek(new Date()), answers, back: me.open.jwk }, me, Date.now() - (i + 1) * 3_720_000);
    return { parcel, claim: await openSaid(parcel, unb64u(ANSWERS_KEY)) as Claim, question: null, decision: null, sample: true };
  }));
}

/** Picks up what America is carrying. One that does not open is counted and left where it was. */
export async function openDesk(text: string) {
  set({ showing: true, open: null, failed: 0 });
  if (!state.items.length) set({ items: await sampleItems() });
  let parcels: Parcel[] = [];
  try {
    const read = JSON.parse(text);
    if (Array.isArray(read)) parcels = read.slice(0, 20);
  } catch {}
  const taken: string[] = [];
  let failed = 0;
  for (const parcel of parcels) {
    try {
      const said = await openSaid(parcel, unb64u(ANSWERS_KEY));
      if (said.kind === 'claim') {
        if (!state.items.some((i) => i.parcel.id === parcel.id)) set({ items: [{ parcel, claim: said, question: null, decision: null, sample: false }, ...state.items] });
      } else {
        // A reply counts only from the phone that sent the claim it is about.
        const item = state.items.find((i) => i.parcel.id === said.about && i.parcel.signer.x === parcel.signer.x && i.parcel.signer.y === parcel.signer.y);
        if (!item?.question) throw new Error('A reply to nothing');
        change(item.parcel.id, { question: { ...item.question, reply: said.text } });
      }
      taken.push(parcel.id);
    } catch {
      failed++;
    }
  }
  set({ failed });
  if (taken.length) tellApp('america', 'hosted-taken', { ids: taken.join(',') });
}

const change = (id: string, next: Partial<Item>) => set({ items: state.items.map((i) => (i.parcel.id === id ? { ...i, ...next } : i)) });

async function write(item: Item, word: Word) {
  if (item.sample) return;
  const envelope = await sealWord(word, item.parcel, item.claim.back, unb64u(WORDS_KEY));
  tellApp('america', 'hosted-word', { about: item.parcel.id, envelope: JSON.stringify(envelope) });
}

/** What a worker can ask, for the answers this person gave. Each comes with the replies to pick from. */
export function questionsFor({ answers }: Claim): { ask: string; replies: string[] }[] {
  const out = [];
  if (answers.worked === 'Yes') out.push({ ask: 'Is that pay from the job you lost?', replies: ['Yes, it’s my last pay', 'No, it’s from new work'] });
  if (answers.able === 'No') out.push({ ask: 'Could you have worked most days that week?', replies: ['Yes', 'No'] });
  if (answers.refused === 'Yes') out.push({ ask: 'Why did you turn the work down?', replies: ['The pay was much lower', 'It was too far away', 'Health or family'] });
  if (answers.search === 'Fewer than four') out.push({ ask: 'Did Utah excuse you from looking for work?', replies: ['Yes', 'No'] });
  return out.length ? out : [{ ask: 'Is your mailing address still the same?', replies: ['Yes', 'No'] }];
}
export const toLook = ({ answers }: Claim) => asked(answers).filter((q) => q.look && q.look === answers[q.id]);

export const pick = (id: string | null) => set({ open: id });
export const leaveDesk = () => set({ showing: false, open: null });

export async function askPerson(item: Item, question: { ask: string; replies: string[] }) {
  change(item.parcel.id, { question: { ask: question.ask, reply: null } });
  await write(item, { kind: 'question', about: item.parcel.id, ...question });
}

export async function decide(item: Item, allowed: boolean, why: string | null) {
  change(item.parcel.id, { decision: { allowed, why } });
  await write(item, { kind: 'decision', about: item.parcel.id, allowed, why });
}
