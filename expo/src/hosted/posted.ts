// America's side of a form that is only a type: the one this person opened, and sending it.
import { useMemo } from 'react';

import { PERSONAS, type Child } from '../data';
import type { Files } from '../records/files';
import { personaNow, postedNow, setPosted, useWallet } from '../store';
import { UNLOCK } from '../unlock';
import { AGENCIES, sealForm, type AgencyId, type Signer } from './typed';
import type { Files as Picked } from './state';
import { readForm } from './schema';
import { applying, left, localDay, problems, record, WITH_IDENTITY, type Answers, type DocRef, type Known, type Language } from './types';

export function usePosted() {
  const { posted } = useWallet();
  const source = posted?.source;
  const form = useMemo(() => (source ? readForm(source) : null), [source]);
  return posted && form ? { ...posted, form, who: AGENCIES[posted.agency] } : null;
}

const iso = (us: string) => us.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2');

/** What America can answer a type with: this person's own facts, and only the ones the wallet holds. */
export function factsNow(home: string, files: Files, children: Child[]): Known {
  const { name, born, marriage, itin } = PERSONAS[personaNow()];
  const wed = marriage && new Date(`${marriage.date} 12:00 UTC`);
  return {
    FullName: name, BirthDate: iso(born), MailingAddress: home,
    // Only that there is one. The number never comes into America's forms.
    SocialSecurityNumber: itin ? undefined : WITH_IDENTITY,
    SpouseName: marriage?.spouse, MarriageDate: wed && !Number.isNaN(wed.getTime()) ? wed.toISOString().slice(0, 10) : undefined,
    ServiceBranch: files.defense?.fields.Branch, DischargeType: files.archives?.fields['Character of service'],
    children: children.map((c) => ({ ChildName: c.name, ChildBirthDate: iso(c.born) })),
  };
}

/** An agency's app sent a type. One that cannot be read is dropped, and the one already open stays as it is. */
export function formArrived(agency: AgencyId, source: string) {
  try {
    readForm(source);
  } catch {
    return false;
  }
  const now = postedNow();
  if (now?.agency !== agency || now.source !== source) setPosted({ agency, source, draft: null, sent: null });
  return true;
}

/** Keeps what has been answered when a form is closed before it is sent. */
export function keepDraft(source: string, answers: Answers, files: Picked, language: Language | null) {
  const now = postedNow();
  if (now && now.source === source && !now.sent) setPosted({ ...now, draft: { answers, files, language } });
}

export async function sendForm(answers: Answers, files: Picked, also: Signer[] = [], language: Language | null = null) {
  const now = postedNow();
  if (!now || now.sent) return;
  const form = readForm(now.source);
  const at = Date.now();
  const today = localDay(at);
  if (left(form, answers).length || problems(form, answers, today).length) return;
  const documents = applying(form.fields, answers, today).flatMap((f) => (f.kind === 'document' && answers[f.path] ? [{ path: f.path, ...files[(answers[f.path] as DocRef).sha256] }] : []));
  const parcel = await sealForm(now.agency, now.source, form, record(form, answers, today), documents, at, also, language);
  if (postedNow()?.sent || postedNow()?.source !== now.source) return;
  const { short, full } = AGENCIES[now.agency];
  setPosted({ ...now, draft: null, sent: { id: parcel.id, at: parcel.at, parcel } }, { title: form.name, what: `Your answers, sealed to ${short}`, meta: `${full} · one time · sent with ${UNLOCK} · today` });
}

/** The agency has it, so America lets go of it. */
export function formTaken(agency: AgencyId, id: string) {
  const now = postedNow();
  if (now?.sent && now.agency === agency && now.sent.id === id) setPosted({ ...now, sent: { ...now.sent, parcel: null } });
}
