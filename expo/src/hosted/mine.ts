// America's side of a hosted form: what this phone sent, what America is still carrying, and what came back.
import { PERSONAS } from '../data';
import type { Envelope } from '../notify/envelope';
import { hostedNow, personaNow, setHosted, useWallet } from '../store';
import { UNLOCK } from '../unlock';
import { makeMe, openWord, sealSaid, type Answers, type Word } from './form';
import { NOTHING } from './state';

export const useHosted = () => useWallet().hosted;

export async function sendWeek(week: string, answers: Answers) {
  if (hostedNow().sent) return;
  const me = await makeMe();
  const parcel = await sealSaid({ kind: 'claim', name: PERSONAS[personaNow()].name, week, answers, back: me.open.jwk }, me);
  setHosted({ ...NOTHING, me, sent: { id: parcel.id, at: parcel.at, week }, carrying: [parcel] }, { title: 'Utah weekly claim', what: 'Your answers, sealed to Utah', meta: `Utah Workforce Services · one time · sent with ${UNLOCK} · today` });
}

export async function sendReply(text: string) {
  const now = hostedNow();
  if (!now.me || !now.question || now.replied || !now.question.replies.includes(text)) return;
  const parcel = await sealSaid({ kind: 'reply', about: now.question.about, text }, now.me);
  setHosted({ ...hostedNow(), replied: text, carrying: [...now.carrying, parcel] });
}

/** The state has these, so America lets go of them. */
export function pickedUp(ids: string[]) {
  const now = hostedNow();
  setHosted({ ...now, carrying: now.carrying.filter((p) => !ids.includes(p.id)) });
}

/** Something for this phone's claim. It is not opened, and nothing about it is said, until the person looks. */
export function wordArrived(id: string, envelope: Envelope) {
  const now = hostedNow();
  if (now.sent?.id !== id) return false;
  setHosted({ ...now, arrived: envelope });
  return true;
}

/** Opens what arrived. A word the state did not sign, or about another claim, is dropped. */
export async function openArrived() {
  const now = hostedNow();
  if (!now.me || !now.arrived) return;
  let word: Word | null = null;
  try {
    word = await openWord(now.arrived, now.me);
  } catch {}
  if (word?.about !== now.sent?.id) word = null;
  if (word?.kind === 'question') setHosted({ ...now, arrived: null, question: word, replied: null });
  else if (word?.kind === 'decision') setHosted({ ...now, arrived: null, decision: word });
  else setHosted({ ...now, arrived: null });
}
