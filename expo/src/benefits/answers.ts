// The answers a person gives the benefit finder. They are kept in memory for this visit, on this phone, and are
// never logged in Activity or sent anywhere: finding a benefit shares nothing.
import { useMemo, useSyncExternalStore } from 'react';

import { usePersona, useWallet } from '../store';
import { known, type Answer, type Answers } from './finder';

let given: { person: string; answers: Answers } = { person: '', answers: {} };
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Sets an answer, or clears it. The key carries the person so a new person starts with none. */
export function answer(person: string, key: string, value: Answer | undefined) {
  given = { person, answers: { ...(given.person === person ? given.answers : {}), [key]: value } };
  listeners.forEach((fn) => fn());
}

/** What the wallet knows, with what the person answered on top. */
export function useAnswers() {
  const person = usePersona();
  const { order } = useWallet();
  const now = useSyncExternalStore(subscribe, () => given, () => given);
  return useMemo(() => {
    const facts = known(person, order);
    const mine = now.person === person.id ? now.answers : {};
    // A fact a card states is not asked again, so an answer of the person's own never competes with it.
    const answers: Answers = { ...Object.fromEntries(Object.entries(mine).filter(([, v]) => v !== undefined)), ...Object.fromEntries(facts.map((f) => [f.key, f.answer])) };
    return { person: person.id, facts, answers, set: (key: string, value: Answer | undefined) => answer(person.id, key, value) };
  }, [person, order, now]);
}
