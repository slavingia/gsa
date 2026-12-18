import type { PersonaId } from '../data';
import { utf8 } from '../online/b64';

export type Question =
  | { kind: 'veteran' }
  | { kind: 'age'; under: boolean; limit: number }
  | { kind: 'income'; limit: number };

export const ages = [
  { kind: 'age', under: false, limit: 21 },
  { kind: 'age', under: true, limit: 35 },
  { kind: 'age', under: true, limit: 55 },
] as const;
export const incomes = [40000, 60000, 80000].map((limit) => ({ kind: 'income' as const, limit }));
export const dollars = (amount: number) => '$' + amount.toLocaleString('en-US');
export const kinds = ['veteran', 'age', 'income'] as const;
export type Kind = Question['kind'];
export const bits = { veteran: 1, age: 8, income: 24 };
export const agencies = { va: 'VA', utah: 'Utah', ny: 'New York', passport: 'State Department', irs: 'IRS' };
export type Issuer = keyof typeof agencies;
const fields = { veteran: 'veteran', age: 'age in years on 2026-12-13', income: '2025 household income in whole dollars' };
export const grant = 'Cinder Mill trades training grant';

export type Request = {
  asker: PersonaId;
  purpose: typeof grant | null;
  nonce: Uint8Array;
  issued: number;
  expires: number;
  key: Uint8Array;
  signature: Uint8Array;
  questions: Question[];
};

export function questionText(q: Question) {
  switch (q.kind) {
    case 'veteran': return 'Are you a veteran?';
    case 'age': return q.under ? `Are you under ${q.limit}?` : `Are you ${q.limit} or older?`;
    case 'income': return `Was your 2025 household income under ${dollars(q.limit)}?`;
  }
}

export function source(q: Question, issuer?: Issuer) {
  if (issuer) return agencies[issuer];
  return q.kind === 'age' ? 'State or passport' : q.kind === 'veteran' ? 'VA' : 'IRS';
}

export function matches(q: Question, value: number) {
  if (q.kind === 'veteran') return value === 1;
  return q.kind === 'age' && !q.under ? value >= q.limit : value < q.limit;
}

export function signingInput(kind: Kind, issuer: Issuer, batch: string, commitment: string) {
  return utf8(JSON.stringify(['Login sample / attribute / v1', issuer, fields[kind], bits[kind], batch, commitment]));
}

export type Attestation = { issuer: Issuer; commitment: string; signature: string };
export type Attribute = Attestation & { value: number; blind: string };
export type Records = { batch: string; attributes: Record<Kind, Attribute> };
export type Answer = { question: Question; result: boolean | null; issuer?: Issuer };
export type History = { role: 'asked' | 'answered'; asker: PersonaId; answers: Answer[] };

export function changedLimit(history: History[], asker: PersonaId, question: Question) {
  if (question.kind === 'veteran') return false;
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (item.role !== 'answered' || item.asker !== asker) continue;
    const first = item.answers.find((a) => a.question.kind === question.kind)?.question;
    if (first && first.kind !== 'veteran') return first.limit !== question.limit;
  }
  return false;
}
