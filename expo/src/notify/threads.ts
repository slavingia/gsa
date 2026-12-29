import type { PersonaId } from '../data';

/** A conversation with one agency. The person answers by picking a reply, so nothing private is ever typed. */
export type Thread = {
  id: string;
  agency: 'ssa' | 'va';
  title: string;
  at: number;
  read: boolean;
  messages: { from: 'agency' | 'you'; text: string }[];
  /** The replies on offer, each with what the agency says back. */
  choices?: { label: string; answer: string }[];
};

export const THREAD_AGENCY: Record<Thread['agency'], string> = { ssa: 'Social Security', va: 'Veterans Affairs' };

const HOUR = 3600000;

/** What is already in the inbox of a sample person who has a Social Security record. */
export function startThreads(person: PersonaId, now = Date.now()): Thread[] {
  if (person === 'ana') return [];
  return [{
    id: 'statement', agency: 'ssa', title: 'How do you want your statement?', at: now - 30 * HOUR, read: false,
    messages: [{ from: 'agency', text: 'Your yearly Social Security statement is ready. We can send it here, by mail, or both. Which do you want?' }],
    choices: [
      { label: 'Only here', answer: 'Done. Your statement comes here from now on. You can change this any time.' },
      { label: 'Here and by mail', answer: 'Done. You’ll get it here now and by mail in about two weeks.' },
    ],
  }];
}
