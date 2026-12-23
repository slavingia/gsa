// The benefit finder's rules, read from the code behind USA.gov's benefit finder (the 10x project BEARS,
// GSA-TTS/usagov-benefits-eligibility, public domain). `bears.json` is written by scripts/make_life_events.py and is
// never edited by hand. This file only does what that site's own store does: compare answers with each rule.
import type { CardId, Persona } from '../data';
import bears from './bears.json';

export type EventId = keyof typeof bears.events;
export type Answer = true | string;
export type Answers = Record<string, Answer | undefined>;
export type Criterion = { label: string; type: 'boolean' | 'radio' | 'select' | 'date'; values?: string[] };
export type Rule = { key: string; accept: (string | boolean)[]; label?: string };
export type Benefit = { id: string; title: string; agency: string; link: string; summary: string; events: string[]; rules: Rule[] };
/** `yes`: every rule is met. `no`: an answer rules it out. `maybe`: nothing rules it out and something is unanswered. */
export type Standing = 'yes' | 'maybe' | 'no';

export const SOURCE = bears.source;
export const EVENTS = bears.events as Record<EventId, { title: string; summary: string; first: string[]; groups: { label: string; keys: string[] }[] }>;
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];
export const CRITERIA = bears.criteria as Record<string, Criterion>;
export const BENEFITS = bears.benefits as Benefit[];

export const isEvent = (id: unknown): id is EventId => typeof id === 'string' && id in EVENTS;
export const benefit = (id: unknown) => BENEFITS.find((b) => b.id === id);
export const benefitsFor = (event: EventId) => BENEFITS.filter((b) => b.events.includes(event));

/** MM/DD/YYYY, as the wallet prints a date. */
function parse(date: string) {
  const [m, d, y] = date.split(/[/-]/).map(Number);
  return new Date(y, m - 1, d);
}

/**
 * The site's date rules: `>65years` is older than 65, `<18years` younger than 18 (or, for an event, within 18 years),
 * `<01-01-1978` before that day and `>01-20-2020` after it. Every rule in the list has to hold.
 */
export function dateMeets(date: string, accept: string[], now: Date) {
  const when = parse(date);
  return accept.every((rule) => {
    const op = rule[0];
    const rest = rule.slice(1).toLowerCase();
    if (rest.endsWith('years')) {
      const edge = new Date(now.getFullYear() - parseInt(rest, 10), now.getMonth(), now.getDate());
      return op === '>' ? when < edge : when > edge;
    }
    return op === '>' ? when > parse(rest) : when < parse(rest);
  });
}

/** Whether one rule is met, or null when its question has no answer yet. A box left unticked is no answer, as on the site. */
export function meets(rule: Rule, answers: Answers, now: Date): boolean | null {
  const answer = answers[rule.key];
  if (answer === undefined) return null;
  if (CRITERIA[rule.key].type === 'date') return typeof answer === 'string' && dateMeets(answer, rule.accept as string[], now);
  return rule.accept.includes(answer);
}

export function standing(b: Benefit, answers: Answers, now: Date): { standing: Standing; met: number; of: number } {
  const results = b.rules.map((rule) => meets(rule, answers, now));
  const met = results.filter((r) => r === true).length;
  return { standing: results.includes(false) ? 'no' : met === results.length ? 'yes' : 'maybe', met, of: results.length };
}

/** A life event's benefits in three lists, each with the most rules met first, as the site sorts them. */
export function sorted(event: EventId, answers: Answers, now: Date) {
  const all = benefitsFor(event).map((b) => ({ benefit: b, ...standing(b, answers, now) })).sort((a, b) => b.met - a.met);
  return { yes: all.filter((r) => r.standing === 'yes'), maybe: all.filter((r) => r.standing === 'maybe'), no: all.filter((r) => r.standing === 'no') };
}

/** The questions a life event asks, in the site's order, without the three dates of someone's death and funeral. */
export function questions(event: EventId) {
  const { first, groups } = EVENTS[event];
  return [{ label: 'Start here', keys: first.filter((k) => k !== 'applicant_date_of_birth') }, ...groups];
}

/** What the rule asks for, in the benefit's own words when it has them. */
export const ruleLabel = (rule: Rule) => rule.label || CRITERIA[rule.key].label;

export type Known = { key: string; answer: Answer; says: string; from: string };

/**
 * What the wallet already holds that answers a question. Only a fact some card or record states outright is used:
 * a U.S. passport is citizenship, a veteran ID or a CAC is service, a signed marriage record is a marriage.
 * A card that is missing answers nothing: no passport does not mean not a citizen.
 */
export function known(person: Pick<Persona, 'born' | 'marriage'>, cards: CardId[]): Known[] {
  const out: Known[] = [{ key: 'applicant_date_of_birth', answer: person.born, says: `Born ${person.born}`, from: 'Your verified identity' }];
  if (cards.includes('veteran')) out.push({ key: 'applicant_served_in_active_military', answer: 'yes', says: 'You served in the military', from: 'Your veteran ID' });
  else if (cards.includes('cac')) {
    out.push({ key: 'applicant_served_in_active_military', answer: 'yes', says: 'You serve in the military', from: 'Your CAC' });
    out.push({ key: 'applicant_service_status', answer: 'an active-duty service member', says: 'On active duty', from: 'Your CAC' });
  }
  if (cards.includes('passport')) out.push({ key: 'applicant_citizen_status', answer: true, says: 'U.S. citizen', from: 'Your passport' });
  if (person.marriage) out.push({ key: 'applicant_marital_status', answer: 'married', says: 'Married', from: 'Your marriage record' });
  return out;
}

/** The two dates about a death are a choice of period, never a typed date. Each stands for a day inside it. */
export const PERIODS: Record<string, { title: string; date: (now: Date) => string }[]> = {
  deceased_date_of_death: [
    { title: 'Within the last two years', date: (now) => ago(now, 1) },
    { title: 'More than two years ago', date: (now) => ago(now, 5) },
    { title: 'Before 1978', date: () => '06/15/1977' },
  ],
  deceased_date_of_funeral: [
    { title: 'Within the last two years', date: (now) => ago(now, 1) },
    { title: 'Longer ago, after January 20, 2020', date: () => '06/15/2020' },
    { title: 'Before January 20, 2020', date: () => '06/15/2019' },
  ],
};

function ago(now: Date, years: number) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(now.getMonth() + 1)}/${two(now.getDate())}/${now.getFullYear() - years}`;
}

export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The host of an agency's page, for the button that opens it. */
export const host = (link: string) => link.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
