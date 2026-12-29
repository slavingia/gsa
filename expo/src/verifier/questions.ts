import type { PersonaId } from '../data';
import { utf8 } from '../online/b64';
import { AGENCIES, attributeBits, attributeKey, dollars, everyLine, fact, freshness, lineLabel, RELIEF, type AgencyId, type Fact, type FactId, type Line } from './facts';

export { dollars } from './facts';

export type Question = { fact: FactId; limit?: number; under?: boolean };

const LESS = new Set([40000, 60000, 80000, RELIEF]);

export const CAP = 4;
export const LINES = 2;
export const heavy = (q: Question) => fact(q.fact).shape === 'threshold' || !!freshness(fact(q.fact)).until;
export const fits = (questions: Question[]) => questions.length <= CAP && questions.filter(heavy).length <= LINES;
export const relief = 'Utah property tax relief';

export function ask(id: FactId, line = 0): Question {
  const f = fact(id);
  if (f.shape !== 'threshold') return { fact: id };
  const { limit, under } = everyLine(f)[line];
  return { fact: id, limit, under };
}

export function lineOf(q: Question): Line {
  if (q.limit === undefined) throw new Error('No line');
  return { limit: q.limit, under: !!q.under };
}

export const sameQuestion = (a: Question, b: Question) => a.fact === b.fact && a.limit === b.limit && !!a.under === !!b.under;
export const topicKey = (q: Question) => attributeKey(fact(q.fact));
export const agencyOf = (q: Question): AgencyId => fact(q.fact).agency;
export const source = (q: Question) => AGENCIES[agencyOf(q)].name;

/** An income line in words. Some rules say “less than” a figure and some “not over” it; those are kept as the next whole dollar. */
const upTo = (limit: number) => (LESS.has(limit) ? `under ${dollars(limit)}` : `${dollars(limit - 1)} or less`);

function thresholdText(f: Fact, { limit, under }: Line, who: 'they' | 'you') {
  const are = who === 'they' ? 'Are they' : 'Are you';
  const their = who === 'they' ? 'their' : 'your';
  switch (f.id) {
    case 'age': return under ? `${are} under ${limit}?` : `${are} ${limit} or older?`;
    case 'agi': return `Was ${their} 2025 adjusted gross income ${upTo(limit)}?`;
    case 'household': return `Are ${limit} or more people on ${their} 2025 return?`;
    case 'rating': return `Is ${their} VA disability rating ${limit}% or more?`;
    default: return `Is ${their} monthly benefit under ${dollars(limit)}?`;
  }
}

export function questionText(q: Question, who: 'they' | 'you' = 'you') {
  const f = fact(q.fact);
  if (f.shape === 'threshold') return thresholdText(f, lineOf(q), who);
  return who === 'they' ? f.asks : f.reads;
}

export function topic(q: Question) {
  const f = fact(q.fact);
  if (f.shape !== 'threshold') return f.label;
  const line = lineOf(q);
  switch (f.id) {
    case 'agi': return `2025 adjusted gross income ${LESS.has(line.limit) ? 'under ' + dollars(line.limit) : 'at or under ' + dollars(line.limit - 1)}`;
    case 'household': return `${line.limit} or more on the 2025 return`;
    case 'rating': return `Disability rating ${line.limit}% or more`;
    case 'benefit': return `Monthly benefit under ${dollars(line.limit)}`;
    default: return lineLabel(f, line);
  }
}

export function meaning(q: Question) {
  const f = fact(q.fact);
  if (f.shape === 'status') return f.no;
  if (f.shape === 'value') return '';
  const { limit, under } = lineOf(q);
  switch (f.id) {
    case 'age': return `you’re ${under ? 'at least' : 'under'} ${limit}`;
    case 'agi': return `your adjusted gross income was ${LESS.has(limit) ? 'at least ' + dollars(limit) : 'more than ' + dollars(limit - 1)}`;
    case 'household': return `fewer than ${limit} people are on your return`;
    case 'rating': return `your rating is under ${limit}%`;
    default: return `your monthly benefit is at least ${dollars(limit)}`;
  }
}

export function matches(q: Question, value: number) {
  const f = fact(q.fact);
  if (f.shape === 'status') return value === 1;
  if (f.shape === 'value') return true;
  return q.under ? value < q.limit! : value >= q.limit!;
}

export function factHeader(f: Fact) {
  const { window = 0, until = false } = freshness(f);
  return utf8(JSON.stringify(['Login sample / fact / v3', f.agency, f.field, attributeBits(f), window, until]));
}

export type Request = {
  asker: PersonaId;
  purpose: string | null;
  nonce: Uint8Array;
  issued: number;
  expires: number;
  key: Uint8Array;
  signature: Uint8Array;
  questions: Question[];
};

export type Attribute = { value: number; attested: number; until?: number; signature: string };
export type Records = { subject: string; attributes: Record<string, Attribute> };
export type Answer = { question: Question; result: boolean | null; value?: number };
export type History = { role: 'asked' | 'answered' | 'prepared'; asker: PersonaId; answers: Answer[] };

export const held = (records: Records, q: Question): Attribute | undefined => records.attributes[topicKey(q)];

export function changedLimit(history: History[], asker: PersonaId, question: Question) {
  if (fact(question.fact).shape === 'status') return false;
  const key = topicKey(question);
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (item.role !== 'answered' || item.asker !== asker) continue;
    const first = item.answers.find((a) => topicKey(a.question) === key)?.question;
    if (first) return !sameQuestion(first, question);
  }
  return false;
}

export type Preset = { id: string; title: string; sub: string; purpose: string; questions: Question[] };

export const PRESETS: Preset[] = [
  { id: 'senior', title: 'Senior discount', sub: '65 or older', purpose: 'Senior discount', questions: [ask('age', 3)] },
  { id: 'adult', title: 'Age check', sub: '21 or older', purpose: 'Age check', questions: [ask('age', 1)] },
  { id: 'veteran', title: 'Veteran discount', sub: 'Veteran', purpose: 'Veteran discount', questions: [ask('veteran')] },
  { id: 'military', title: 'Military discount', sub: 'On active duty', purpose: 'Military discount', questions: [ask('active')] },
  { id: 'property', title: 'Property tax exemption', sub: 'Veteran · Rating 10% or more', purpose: 'Property tax exemption', questions: [ask('veteran'), ask('rating', 0)] },
  { id: 'phone', title: 'Lifeline phone discount', sub: 'Receives SSI', purpose: 'Lifeline phone discount', questions: [ask('ssi')] },
  { id: 'waiver', title: 'Youth program scholarship', sub: 'Ogden · Income $46,771 or less · Family of 4', purpose: 'Marshall White Center scholarship', questions: [ask('agi', 4), ask('household', 1)] },
];

/** What a Utah county asks for its two kinds of property tax relief: the low-income abatement, and the exemption for a veteran with a disability. */
export const reliefQuestions = [ask('agi', 3), ask('veteran'), ask('rating', 0)];
export const PURPOSES = [relief, ...PRESETS.map((p) => p.purpose)];
