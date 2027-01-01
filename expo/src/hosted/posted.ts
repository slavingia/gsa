// America's side of a form that is only a type: the one this person opened, and sending it.
import { useMemo } from 'react';

import { PERSONAS } from '../data';
import { personaNow, postedNow, setPosted, useWallet } from '../store';
import { UNLOCK } from '../unlock';
import { AGENCIES, sealForm, type AgencyId } from './typed';
import { left, readType, record, type Answers, type Fact } from './types';

export function usePosted() {
  const { posted } = useWallet();
  const form = useMemo(() => (posted ? readType(posted.source) : null), [posted]);
  return posted && form ? { ...posted, form, who: AGENCIES[posted.agency] } : null;
}

/** What America can answer a type with. */
export function factsNow(home: string): Record<Fact, string> {
  const { name, born } = PERSONAS[personaNow()];
  const [month, day, year] = born.split('/');
  return { FullName: name, BirthDate: `${year}-${month}-${day}`, MailingAddress: home };
}

/** An agency's app sent a type. One that cannot be read is dropped, and the one already open stays as it is. */
export function formArrived(agency: AgencyId, source: string) {
  try {
    readType(source);
  } catch {
    return false;
  }
  const now = postedNow();
  if (now?.agency !== agency || now.source !== source) setPosted({ agency, source, sent: null });
  return true;
}

export async function sendForm(answers: Answers) {
  const now = postedNow();
  if (!now || now.sent) return;
  const form = readType(now.source);
  if (left(form, answers).length) return;
  const parcel = await sealForm(now.agency, now.source, form, record(form, answers));
  if (postedNow() !== now) return;
  const { short, full } = AGENCIES[now.agency];
  setPosted({ ...now, sent: { id: parcel.id, at: parcel.at, parcel } }, { title: form.name, what: `Your answers, sealed to ${short}`, meta: `${full} · one time · sent with ${UNLOCK} · today` });
}

/** The agency has it, so America lets go of it. */
export function formTaken(agency: AgencyId, id: string) {
  const now = postedNow();
  if (now?.sent && now.agency === agency && now.sent.id === id) setPosted({ ...now, sent: { ...now.sent, parcel: null } });
}
