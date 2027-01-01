import { fromSchema } from '../../hosted/schema';
import { applying, asTyped, every, GUARDED, held, left, setAll, shown, understood, WITH_IDENTITY, type Answers, type Field, type Form, type Known } from '../../hosted/types';
import { fills } from '../words';
import { F } from './words';

/** A form this app can draw, fill in and send, or why it can't. Found out before anyone starts one. */
export function readPublished(definition: string): { form: Form } | { cannot: string } {
  let form: Form;
  try {
    form = fromSchema(definition);
  } catch {
    return { cannot: F.cannot.unread };
  }
  if (form.finish !== 'sealed') return { cannot: F.cannot.finish };
  if (form.signers.length) return { cannot: F.cannot.signers };
  const fields = every(form.fields);
  if (fields.some((f) => f.kind === 'document')) return { cannot: F.cannot.document };
  if (fields.some((f) => f.kind === 'typed' && GUARDED.includes(f.is))) return { cannot: F.cannot.guarded };
  return { form };
}

const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * What Login.gov gave with the person's agreement, as the facts a form can ask for. The Social Security number is not
 * here: Login.gov seals it to the agency itself, and this only says that it goes.
 */
export function knownFrom(prefill: Record<string, unknown>, agreed: string[]): Known {
  const name = [words(prefill.given_name), words(prefill.family_name)].filter(Boolean).join(' ');
  const formatted = words((prefill.address as Record<string, unknown> | undefined)?.formatted);
  const known: Known = {};
  if (name) known.FullName = name;
  if (words(prefill.birthdate)) known.BirthDate = words(prefill.birthdate);
  if (formatted) known.MailingAddress = formatted.split(/\s*\n\s*/).filter(Boolean).join(', ');
  if (agreed.includes('social_security_number')) known.SocialSecurityNumber = WITH_IDENTITY;
  return known;
}

/** The page as it stands, taken as final: a question that can be left out was, and a list is as long as it looks. */
export const settle = (fields: Field[], answers: Answers): Answers =>
  applying(fields, answers).reduce((a, f) => (f.compute ? a : f.kind === 'list' ? setAll(f, a, true) : f.optional && a[f.path] === undefined ? { ...a, [f.path]: null } : a), answers);

const NUMERIC = ['dollars', 'number', 'year'];

/** What is wrong with something typed, in words, or null when nothing is. */
export function wrongWith(field: Field, text: string): string | null {
  if (!text.trim() || understood(field, text) !== undefined) return null;
  const { is, min, max } = field.kind === 'typed' ? field : { is: 'date' as const, min: null, max: null };
  const loose = field.kind === 'typed' ? { ...field, min: null, max: null } : field;
  // The same words without the limits say whether the trouble is what was typed or how much.
  if (NUMERIC.includes(is) && is !== 'year' && understood(loose, text) !== undefined) return min !== null && max !== null ? fills(F.wrong.between, min, max) : min !== null ? fills(F.wrong.least, min) : fills(F.wrong.most, max ?? 0);
  return F.wrong[is as keyof typeof F.wrong] ?? F.wrong.text;
}

/** What a box holds: the words as they were typed, which may not be an answer yet, or else the answer as someone would type it. */
export const textOf = (field: Field, answers: Answers, texts: Answers): string => {
  const typed = texts[field.path];
  return typeof typed === 'string' ? typed : asTyped(field, answers[field.path]);
};

/** How many answers are still to be given or put right. Words that aren't an answer count where one is optional too, so they are never dropped unsaid. */
export const unfinished = (form: Form, answers: Answers, texts: Answers): number =>
  left(form, answers).length + applying(form.fields, answers).filter((f) => f.optional && wrongWith(f, textOf(f, answers, texts))).length;

/** One answer as the review and the questions both show it. The Social Security number is never more than a promise. */
export function factRow(field: Field, answers: Answers, known: Known, agency: string) {
  const fromLogin = field.kind === 'fact' && held(field, known) !== undefined && answers[field.path] === held(field, known);
  const number = field.kind === 'fact' && field.fact === 'SocialSecurityNumber';
  const plain = (field.kind === 'fact' && F.facts[field.fact]) || field.short;
  return { key: field.path, label: field.worded && field.ask.length <= 90 ? field.ask : plain, value: shown(field, answers[field.path]), note: number ? fills(F.ask.number, agency) : fromLogin ? F.ask.known : field.compute ? F.ask.sum : undefined };
}
