import copy from './usagov.json';

export type Language = 'en' | 'es';
export type EventId = 'death' | 'disability' | 'retirement';
export type Day = { year: number; month: number; day: number };
export type Answer = number | Day;
export type Answers = Record<string, Answer | undefined>;
export type Question = { key: string; legend: string; hint?: string; required?: boolean; type: 'date' | 'choice'; options?: string[]; when?: { key: string; is: number } };
export type Section = { heading: string; questions: Question[] };
export type Rule = { key: string; label: string; accept?: number[]; dates?: string[]; unasked?: boolean };
export type Benefit = { id: string; title: string; agency: string; summary: string; link: string; english?: boolean; rules: Rule[] };
export type Event = { name: string; about: string; title: string; summary: string; time: string; sections: Section[]; benefits: Benefit[] };
export type Standing = 'likely' | 'more' | 'not';
export type Judged = { benefit: Benefit; standing: Standing; met: number; of: number };

export const SOURCE = copy.source;
export const EVENT_IDS: EventId[] = ['death', 'disability', 'retirement'];
export const LANGUAGES: Language[] = ['en', 'es'];

const TABLES = copy.languages as unknown as Record<Language, Record<EventId, Event>>;

export const isEvent = (id: unknown): id is EventId => typeof id === 'string' && (EVENT_IDS as string[]).includes(id);
export const eventIn = (language: Language, id: EventId): Event => TABLES[language][id];
export const benefitIn = (language: Language, id: EventId, benefit: string | null) => TABLES[language][id].benefits.find((entry) => entry.id === benefit) ?? null;

const RULE = /^(<=|>=|<|>|=)(?:(\d+)years|(\d\d)-(\d\d)-(\d{4}))/;

const count = ({ year, month, day }: Day) => Date.UTC(year, month - 1, day);

export const dayOf = (date: Date): Day => ({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });

export const isDay = (answer: Answer | undefined): answer is Day => typeof answer === 'object' && answer !== null;

export function realDay(value: Day, today: Day): boolean {
  if (![value.year, value.month, value.day].every(Number.isInteger)) return false;
  if (value.year < 1900 || value.month < 1 || value.month > 12 || value.day < 1) return false;
  const made = new Date(Date.UTC(value.year, value.month - 1, value.day));
  if (made.getUTCFullYear() !== value.year || made.getUTCMonth() !== value.month - 1 || made.getUTCDate() !== value.day) return false;
  return count(value) <= count(today);
}

const compare = (operator: string, difference: number) =>
  operator === '>' ? difference > 0 : operator === '>=' ? difference >= 0 : operator === '<' ? difference < 0 : operator === '<=' ? difference <= 0 : difference === 0;

export function dateMeets(chosen: Day, rule: string, today: Day): boolean {
  const parts = RULE.exec(rule);
  if (!parts) return false;
  const [, operator, years, month, day, year] = parts;
  if (years !== undefined) {
    const edge = dayOf(new Date(today.year - Number(years), today.month - 1, today.day));
    return compare(operator, count(edge) - count(chosen));
  }
  return compare(operator, count(chosen) - count({ year: Number(year), month: Number(month), day: Number(day) }));
}

export function meets(rule: Rule, answers: Answers, today: Day): boolean | null {
  if (rule.unasked) return null;
  const answer = answers[rule.key];
  if (answer === undefined) return null;
  if (rule.dates) return isDay(answer) && rule.dates.some((accepted) => dateMeets(answer, accepted, today));
  return typeof answer === 'number' && !!rule.accept?.includes(answer);
}

export function judge(benefit: Benefit, answers: Answers, today: Day): Judged {
  const results = benefit.rules.map((rule) => meets(rule, answers, today));
  const met = results.filter((result) => result === true).length;
  const standing: Standing = met === results.length ? 'likely' : !results.includes(false) && results.includes(null) ? 'more' : 'not';
  return { benefit, standing, met, of: results.length };
}

export const shown = (question: Question, answers: Answers) => !question.when || answers[question.when.key] === question.when.is;

export function heard(event: Event, answers: Answers): Answers {
  const out: Answers = {};
  for (const section of event.sections) for (const question of section.questions) if (shown(question, answers) && answers[question.key] !== undefined) out[question.key] = answers[question.key];
  return out;
}

export function sorted(event: Event, answers: Answers, today: Day): Record<Standing, Judged[]> {
  const given = heard(event, answers);
  const all = event.benefits.map((benefit) => judge(benefit, given, today));
  return { likely: all.filter((entry) => entry.standing === 'likely'), more: all.filter((entry) => entry.standing === 'more'), not: all.filter((entry) => entry.standing === 'not') };
}

export const host = (link: string) => link.replace(/^https:\/\/(www\.)?/, '').split(/[/?#]/)[0];

export const opens = (link: string) => /^https:\/\/[a-z0-9.-]+\.(gov|mil)(\/|$)/.test(link);

export const YES = 0;

export function fromPassport(read: { birthDate: string; nationality: string; issuingState: string }, today: Day): Answers {
  const out: Answers = {};
  const born = /^(\d\d)(\d\d)(\d\d)$/.exec(read.birthDate);
  if (born) {
    const year = 2000 + Number(born[1]);
    const day = { year, month: Number(born[2]), day: Number(born[3]) };
    const placed = realDay(day, today) ? day : { ...day, year: year - 100 };
    if (realDay(placed, today)) out.applicant_date_of_birth = placed;
  }
  if (read.nationality === 'USA' && read.issuingState === 'USA') out.applicant_citizen_status = YES;
  return out;
}
