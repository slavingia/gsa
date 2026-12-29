import { AGENCIES, fact, factByCode, type AgencyId, type Fact } from './facts';
import { OFFICES, PROGRAMS, programByCode, type Need, type Program } from './programs';

export const NEED_VERSION = 1;
export const AGENCY_APPS: AgencyId[] = ['irs', 'va', 'ssa'];

export type Item = { code: number; kind: 'plain' | 'under' | 'least' | 'percent'; number?: number };
export type Source = 'd' | 'w';
export type NeedCode = { program: number; office: number; source: Source; routes: Item[][] };

const LETTER = { under: 'u', least: 'a', percent: 'p' } as const;

function itemFor(need: Need): Item {
  const f = fact(need.fact);
  if (need.percent !== undefined) return { code: f.code, kind: 'percent', number: need.percent };
  if (need.under !== undefined) return { code: f.code, kind: 'under', number: need.under };
  if (f.shape === 'threshold' && need.line !== undefined) {
    const line = f.lines[need.line];
    return { code: f.code, kind: line.under ? 'under' : 'least', number: line.limit };
  }
  return { code: f.code, kind: 'plain' };
}

export function needFor(program: Program, office: number, source: Source): NeedCode {
  return { program: program.code, office, source, routes: program.routes.map((route) => route.needs.map(itemFor)) };
}

const itemText = ({ code, kind, number }: Item) => (kind === 'plain' ? String(code) : `${code}${LETTER[kind]}${number}`);

export function needText({ program, office, source, routes }: NeedCode) {
  return [NEED_VERSION, program, office, source, routes.map((route) => route.map(itemText).join('_')).join('~')].join('.');
}

export type Read =
  | { ok: true; need: NeedCode; program: Program | null; listed: boolean }
  | { ok: false; why: 'newer' | 'invalid' };

function readItem(text: string): Item | null {
  const match = /^([1-9][0-9]{0,2})(?:([uap])([1-9][0-9]{0,7}))?$/.exec(text);
  if (!match) return null;
  const code = Number(match[1]);
  const f = factByCode(code);
  if (!f) return null;
  if (!match[2]) return f.shape === 'threshold' ? null : { code, kind: 'plain' };
  if (f.shape !== 'threshold') return null;
  const kind = match[2] === 'u' ? 'under' : match[2] === 'a' ? 'least' : 'percent';
  const number = Number(match[3]);
  if (kind === 'percent' ? f.id !== 'agi' || number > 400 : number >= 2 ** f.bits) return null;
  return { code, kind, number };
}

export function readNeed(text: string | null | undefined): Read {
  if (!text || text.length > 200) return { ok: false, why: 'invalid' };
  const version = /^([1-9][0-9]{0,2})\./.exec(text);
  if (!version) return { ok: false, why: 'invalid' };
  if (Number(version[1]) > NEED_VERSION) return { ok: false, why: 'newer' };
  const match = /^1\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.([dw])\.([0-9uap_~]{1,160})$/.exec(text);
  if (!match) return { ok: false, why: 'invalid' };
  const routes = match[4].split('~').map((route) => route.split('_').map(readItem));
  if (routes.length > 4 || routes.some((route) => route.length > 4 || route.some((item) => !item))) return { ok: false, why: 'invalid' };
  const need: NeedCode = { program: Number(match[1]), office: Number(match[2]), source: match[3] as Source, routes: routes as Item[][] };
  if (!OFFICES[need.office] || needText(need) !== text) return { ok: false, why: 'invalid' };
  const program = programByCode(need.program) ?? null;
  return { ok: true, need, program, listed: !!program && needText(needFor(program, need.office, need.source)) === text };
}

export const needLink = (base: string, need: NeedCode) => `${base}?need=${needText(need)}`;

export function readNeedLink(link: string): string | null {
  try {
    const url = new URL(link);
    return url.protocol === 'https:' || url.hostname === '127.0.0.1' || url.hostname === 'localhost' ? url.searchParams.get('need') : null;
  } catch {
    return null;
  }
}

export const itemFact = (item: Item): Fact => factByCode(item.code)!;

export function itemLabel(item: Item) {
  const f = itemFact(item);
  if (item.kind === 'percent') return `2025 adjusted gross income at or under ${item.number}% of the poverty guideline`;
  if (f.shape === 'value') return 'Household size';
  if (f.shape === 'status') return f.label;
  const n = item.number!;
  const amount = f.unit === 'dollars' || f.unit === 'monthly' ? '$' + n.toLocaleString('en-US') : f.unit === 'percent' ? `${n}%` : String(n);
  return item.kind === 'under' ? `${f.name} under ${amount}` : `${f.name} ${amount} or more`;
}

export function agenciesOf(routes: Item[][]): AgencyId[] {
  return [...new Set(routes.flat().map((item) => itemFact(item).agency))];
}

export type Opens = { app: 'login' } | { app: 'agency'; agency: AgencyId };

export function opens(routes: Item[][], apps: AgencyId[] = AGENCY_APPS): Opens {
  const agencies = agenciesOf(routes);
  return agencies.length === 1 && apps.includes(agencies[0]) ? { app: 'agency', agency: agencies[0] } : { app: 'login' };
}

export const appName = (agency: AgencyId) => `${AGENCIES[agency].name} app`;
export const samplePrograms = PROGRAMS;
