// The small language a form's rules and sums are written in: `amountDue - payment`, `joint && spouseWorks === 'Yes'`.
// It is a small part of TypeScript's own expressions (Sahil, 2027-01-01: “Probably should be typescript”), read and
// worked out here and never run as code. It has no loops, no way to call out and no way to change an answer. An answer not given yet makes what depends on it unknown, not false, which is the idea taken from the IRS's
// Fact Graph. docs/hosted-forms/schema.md is the whole of it.

/** What a name or a sum can be. `null` is a question that does not apply or was left out. `undefined` is not answered yet. */
export type Worth = string | number | boolean | string[] | null | undefined;
type Sign = '+' | '-' | '*' | '/' | '===' | '!==' | '<' | '<=' | '>' | '>=' | '&&' | '||';
export type Node =
  | { is: 'value'; value: string | number | boolean }
  | { is: 'name'; path: string }
  /** Over every item of a list: the list, and which of each item's answers. */
  | { is: 'each'; of: 'sum' | 'count' | 'any' | 'every'; list: string; path: string }
  | { is: 'not'; a: Node }
  | { is: 'two'; sign: Sign; a: Node; b: Node }
  | { is: 'if'; test: Node; yes: Node; no: Node }
  | { is: 'call'; name: Call; args: Node[] }
  /** A table the form carries: `lookup` is the row an amount falls in, `marginal` takes each row's rate of its own part. */
  | { is: 'table'; of: 'lookup' | 'marginal'; rows: Row[]; a: Node };
/** From this amount on, this value. */
export type Row = [from: number, value: number];
export type Tables = Record<string, Row[]>;
export type Kind = 'number' | 'text' | 'yesno' | 'date' | 'many' | 'other';
type Call = keyof typeof CALLS;
/** What each function takes and gives. `has` and `count` also take a name that is not a plain answer. */
const CALLS = {
  min: { takes: ['number', 'number'], gives: 'number' }, max: { takes: ['number', 'number'], gives: 'number' },
  round: { takes: ['number'], gives: 'number' }, floor: { takes: ['number'], gives: 'number' }, ceil: { takes: ['number'], gives: 'number' },
  years: { takes: ['date', 'date'], gives: 'number' }, /** The calendar year a date is in. */ year: { takes: ['date'], gives: 'number' }, days: { takes: ['date', 'date'], gives: 'number' },
  /** So many days after a date, or the next working day when that is a weekend or a federal holiday. */
  due: { takes: ['date', 'number'], gives: 'date' },
  has: { takes: ['any'], gives: 'yesno' }, includes: { takes: ['many', 'text'], gives: 'yesno' },
} as const;
const EACH = ['sum', 'count', 'any', 'every'];
const WORDS = ['true', 'false', 'today'];
const LIMITS = { text: 600, parts: 200, depth: 20 };

/** What a name stands for, asked of the form while a rule is read. `null` is a name the form does not have. */
export type Named = { path: string; kind: Kind; /** The list it is an item of, when the rule is not in that list too. */ list: string | null; options: string[] | null };
export type Look = (name: string) => Named | null;

export class RuleProblem extends Error {}
const DATE = /^\d{4}-\d\d-\d\d$/;

type Read = { node: Node; kind: Kind; options?: string[] | null };

/** Reads one rule, and refuses it in words when a name is not in the form or the two sides can't be compared. */
export function readRule(text: string, look: Look, tables: Tables = {}): { node: Node; kind: Kind } {
  if (text.length > LIMITS.text) throw new RuleProblem('This rule is too long.');
  const parts = [...text.matchAll(/'((?:[^'\\]|\\.)*)'|(\d+(?:\.\d+)?)|([A-Za-z]\w*(?:\.[A-Za-z]\w*)*)|(===|!==|&&|\|\||<=|>=|[-+*/<>(),?:!])|(\s+)|([\s\S])/g)].filter((m) => m[5] === undefined);
  const odd = parts.find((m) => m[6] !== undefined);
  if (odd) throw new RuleProblem(`“${odd[6]}” isn’t part of a rule.`);
  if (parts.length > LIMITS.parts) throw new RuleProblem('This rule is too long.');
  let at = 0;
  const is = (t: string) => parts[at]?.[1] === undefined && parts[at]?.[0] === t;
  const take = (t: string) => is(t) && !!++at;
  const need = (t: string) => { if (!take(t)) throw new RuleProblem(parts[at] ? `Expected “${t}” before “${parts[at][0]}”.` : `Expected “${t}” at the end.`); };
  const want = (r: Read, kind: Kind, what: string) => { if (r.kind !== kind) throw new RuleProblem(`${what} needs ${SAYS[kind]}.`); return r.node; };
  const named = () => {
    const word = parts[at]?.[3];
    if (!word || WORDS.includes(word)) throw new RuleProblem('Expected a name from the form.');
    at++;
    const found = look(word);
    if (!found) throw new RuleProblem(`The form has no “${word}”.`);
    return { word, ...found };
  };

  function whole(depth: number): Read {
    if (depth > LIMITS.depth) throw new RuleProblem('This rule sits too deep inside itself.');
    const a = either(depth);
    if (!take('?')) return a;
    const test = want(a, 'yesno', '“?”');
    const yes = whole(depth + 1);
    need(':');
    const no = whole(depth + 1);
    if (yes.kind !== no.kind) throw new RuleProblem('Both sides of “? :” have to be the same kind of answer.');
    return { kind: yes.kind, node: { is: 'if', test, yes: yes.node, no: no.node } };
  }
  function either(depth: number): Read {
    let a = both(depth);
    while (take('||')) a = { kind: 'yesno', node: { is: 'two', sign: '||', a: want(a, 'yesno', '“||”'), b: want(both(depth), 'yesno', '“||”') } };
    return a;
  }
  function both(depth: number): Read {
    let a = compared(depth);
    while (take('&&')) a = { kind: 'yesno', node: { is: 'two', sign: '&&', a: want(a, 'yesno', '“&&”'), b: want(compared(depth), 'yesno', '“&&”') } };
    return a;
  }
  function compared(depth: number): Read {
    const a = adds(depth);
    const sign = (['===', '!==', '<=', '>=', '<', '>'] as const).find(take);
    if (!sign) return a;
    const b = adds(depth);
    match(a, b, sign);
    return { kind: 'yesno', node: { is: 'two', sign, a: a.node, b: b.node } };
  }
  /** Two sides have to be the same kind of thing, and a choice has to be one the question offers. */
  function match(a: Read, b: Read, sign: string) {
    const dated = (x: Read, y: Read) => x.kind === 'date' && y.node.is === 'value' && typeof y.node.value === 'string' && DATE.test(y.node.value);
    if (a.kind !== b.kind && !dated(a, b) && !dated(b, a)) throw new RuleProblem(`“${sign}” can’t compare ${SAYS[a.kind]} with ${SAYS[b.kind]}.`);
    if (a.kind === 'many' || a.kind === 'other') throw new RuleProblem(`“${sign}” can’t compare ${SAYS[a.kind]}.`);
    if (sign !== '===' && sign !== '!==' && (a.kind === 'yesno' || a.kind === 'text')) throw new RuleProblem(`“${sign}” needs a number or a date.`);
    offered(a, b);
    offered(b, a);
  }
  function offered(a: Read, b: Read) {
    if (a.options && b.node.is === 'value' && !a.options.includes(b.node.value as string)) throw new RuleProblem(`“${b.node.value}” isn’t one of the choices.`);
  }
  function adds(depth: number): Read {
    let a = times(depth);
    for (let s; (s = (['+', '-'] as const).find(take)); ) a = { kind: 'number', node: { is: 'two', sign: s, a: want(a, 'number', `“${s}”`), b: want(times(depth), 'number', `“${s}”`) } };
    return a;
  }
  function times(depth: number): Read {
    let a = single(depth);
    for (let s; (s = (['*', '/'] as const).find(take)); ) a = { kind: 'number', node: { is: 'two', sign: s, a: want(a, 'number', `“${s}”`), b: want(single(depth), 'number', `“${s}”`) } };
    return a;
  }
  function single(depth: number): Read {
    if (depth > LIMITS.depth) throw new RuleProblem('This rule sits too deep inside itself.');
    const m = parts[at];
    if (!m) throw new RuleProblem('This rule stops too soon.');
    if (take('(')) { const r = whole(depth + 1); need(')'); return r; }
    if (take('!')) return { kind: 'yesno', node: { is: 'not', a: want(single(depth + 1), 'yesno', '“!”') } };
    if (take('-')) return { kind: 'number', node: { is: 'two', sign: '-', a: { is: 'value', value: 0 }, b: want(single(depth + 1), 'number', '“-”') } };
    if (m[1] !== undefined) { at++; return { kind: 'text', node: { is: 'value', value: m[1].replace(/\\(.)/g, '$1') } }; }
    if (m[2] !== undefined) { at++; return { kind: 'number', node: { is: 'value', value: Number(m[2]) } }; }
    if (take('true')) return { kind: 'yesno', node: { is: 'value', value: true } };
    if (take('false')) return { kind: 'yesno', node: { is: 'value', value: false } };
    if (take('today')) return { kind: 'date', node: { is: 'name', path: TODAY } };
    if (m[3] && parts[at + 1]?.[0] === '(') return call(m[3], depth);
    const { word, path, kind, list, options } = named();
    if (list) throw new RuleProblem(`“${word}” is in a list, so say which: sum(${word}), any(${word}) or every(${word}).`);
    return { kind, options, node: { is: 'name', path } };
  }
  function call(name: string, depth: number): Read {
    at += 2;
    if (EACH.includes(name)) {
      const n = named();
      need(')');
      if (name === 'count') return { kind: 'number', node: { is: 'each', of: 'count', list: n.path, path: '' } };
      if (!n.list) throw new RuleProblem(`${name}() needs something inside a list.`);
      const kind = name === 'sum' ? 'number' : 'yesno';
      if (n.kind !== kind) throw new RuleProblem(`${name}() needs ${SAYS[kind]}.`);
      return { kind, node: { is: 'each', of: name as 'sum', list: n.list, path: n.path } };
    }
    if (name === 'lookup' || name === 'marginal') {
      const table = parts[at]?.[3];
      if (!table || !Object.hasOwn(tables, table)) throw new RuleProblem(`${name}() needs a @table this form has.`);
      at++;
      need(',');
      const a = want(whole(depth + 1), 'number', `${name}()`);
      need(')');
      return { kind: 'number', node: { is: 'table', of: name, rows: tables[table], a } };
    }
    if (name === 'fact') {
      // A figure from the IRS's Fact Graph: fact('/totalTax'). Only a form that says which rules it uses has one.
      const path = parts[at]?.[1];
      if (!path || !/^\/[A-Za-z]\w*$/.test(path)) throw new RuleProblem('fact() needs the name of a figure, like fact(\'/agi\').');
      at++;
      need(')');
      const from = look(FACT);
      if (!from) throw new RuleProblem('fact() needs @facts on the form, to say whose rules.');
      return { kind: 'number', node: { is: 'name', path: `${from.path}${path}` } };
    }
    if (!Object.hasOwn(CALLS, name)) throw new RuleProblem(`There is no ${name}().`);
    const { takes, gives } = CALLS[name as Call];
    const args: Read[] = [];
    if (name === 'has') {
      const n = named();
      if (n.list) throw new RuleProblem('has() can’t look inside a list.');
      args.push({ kind: n.kind, node: { is: 'name', path: n.path } });
    } else do args.push(whole(depth + 1)); while (take(','));
    need(')');
    const more = name === 'min' || name === 'max';
    if (more ? args.length < 2 : args.length !== takes.length) throw new RuleProblem(`${name}() needs ${more ? 'two or more values' : takes.length === 1 ? 'one value' : 'two values'}.`);
    args.forEach((a, i) => {
      const kind = takes[Math.min(i, takes.length - 1)];
      const dated = kind === 'date' && a.node.is === 'value' && typeof a.node.value === 'string' && DATE.test(a.node.value);
      if (kind !== 'any' && a.kind !== kind && !dated) throw new RuleProblem(`${name}() needs ${SAYS[kind]}.`);
    });
    return { kind: gives, node: { is: 'call', name: name as Call, args: args.map((a) => a.node) } };
  }
  const { node, kind } = whole(0);
  if (at < parts.length) throw new RuleProblem(`“${parts[at][0]}” doesn’t belong here.`);
  return { node, kind };
}
const SAYS: Record<Kind, string> = { number: 'a number', text: 'words', yesno: 'a yes or no', date: 'a date', many: 'several choices', other: 'this kind of answer' };
export const TODAY = '#today';
/** What stands before a figure from the Fact Graph, and for everything such a figure depends on. */
export const FACT = '#fact';

/** Every name a rule depends on, as paths in the form. */
export function depends(node: Node): string[] {
  switch (node.is) {
    case 'value': return [];
    case 'name': return node.path === TODAY ? [] : [node.path.startsWith(FACT) ? FACT : node.path];
    case 'each': return node.path ? [node.list, node.path] : [node.list];
    case 'not': return depends(node.a);
    case 'two': return [...depends(node.a), ...depends(node.b)];
    case 'if': return [...depends(node.test), ...depends(node.yes), ...depends(node.no)];
    case 'call': return node.args.flatMap(depends);
    case 'table': return depends(node.a);
  }
}

/** The same rule for one item of a list: names inside the list now mean that item's. */
export function movedRule(node: Node, from: string, to: string): Node {
  const go = (n: Node) => movedRule(n, from, to);
  const path = (p: string) => (p.startsWith(`${from}.`) ? to + p.slice(from.length) : p);
  switch (node.is) {
    case 'value': return node;
    case 'name': return { ...node, path: path(node.path) };
    // Over the whole of this very list, from inside one of its items, still means the whole list.
    case 'each': return node.list.startsWith(`${from}.`) ? { ...node, list: path(node.list), path: path(node.path) } : node;
    case 'not': return { ...node, a: go(node.a) };
    case 'two': return { ...node, a: go(node.a), b: go(node.b) };
    case 'if': return { ...node, test: go(node.test), yes: go(node.yes), no: go(node.no) };
    case 'call': return { ...node, args: node.args.map(go) };
    case 'table': return { ...node, a: go(node.a) };
  }
}

/** Six decimal places, so that every reader of the schema gets the same figure. */
const exact = (n: number): number | null => (Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 + 0 : null);
const noon = (d: string) => new Date(`${d.length === 7 ? `${d}-01` : d}T12:00:00Z`);
function years(from: string, to: string) {
  const [a, b] = [noon(from), noon(to)];
  const before = b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate());
  return b.getUTCFullYear() - a.getUTCFullYear() - (before ? 1 : 0);
}

const DAY = 864e5;
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Federal holidays and the District of Columbia's own, which is what “legal holiday” means for a tax deadline (26 U.S.C. 7503). A state's own holidays are not here. */
function holidays(year: number): string[] {
  const on = (m: number, d: number) => new Date(Date.UTC(year, m - 1, d, 12));
  /** One on a Saturday is kept on the Friday, and one on a Sunday on the Monday. */
  const kept = (d: Date) => iso(new Date(d.getTime() + (d.getUTCDay() === 6 ? -DAY : d.getUTCDay() === 0 ? DAY : 0)));
  const nth = (m: number, day: number, n: number) => iso(on(m, 1 + ((day - on(m, 1).getUTCDay() + 7) % 7) + 7 * (n - 1)));
  const may = on(5, 31);
  return [...[on(1, 1), on(4, 16), on(6, 19), on(7, 4), on(11, 11), on(12, 25), ...(year % 4 === 1 ? [on(1, 20)] : [])].map(kept), nth(1, 1, 3), nth(2, 1, 3), iso(on(5, 31 - ((may.getUTCDay() + 6) % 7))), nth(9, 1, 1), nth(10, 1, 2), nth(11, 4, 4), kept(new Date(Date.UTC(year + 1, 0, 1, 12)))];
}
function due(from: string, days: number): string {
  let day = new Date(noon(from).getTime() + days * DAY);
  while (day.getUTCDay() % 6 === 0 || holidays(day.getUTCFullYear()).includes(iso(day))) day = new Date(day.getTime() + DAY);
  return iso(day);
}

/** Works a rule out. `of` gives the worth of a name, and the number of items for a list. */
export function workOut(node: Node, of: (path: string) => Worth): Worth {
  const go = (n: Node) => workOut(n, of);
  switch (node.is) {
    case 'value': return node.value;
    case 'name': return of(node.path);
    case 'not': { const a = go(node.a); return a === undefined ? undefined : a !== true; }
    case 'if': { const t = go(node.test); return t === undefined ? undefined : go(t === true ? node.yes : node.no); }
    case 'each': {
      const n = of(node.list);
      if (n === undefined) return undefined;
      const many = typeof n === 'number' ? n : Array.isArray(n) ? n.length : 0;
      if (node.of === 'count') return many;
      const all = Array.from({ length: many }, (_, i) => of(`${node.list}.${i}${node.path.slice(node.list.length)}`));
      if (node.of === 'sum') return all.includes(undefined) ? undefined : exact(all.reduce<number>((t, v) => t + (typeof v === 'number' ? v : 0), 0));
      const stop = node.of === 'any';
      if (all.some((v) => v !== undefined && (v === true) === stop)) return stop;
      return all.includes(undefined) ? undefined : !stop;
    }
    case 'call': {
      const args = node.args.map(go);
      if (args.includes(undefined)) return undefined;
      const [a, b] = args;
      if (node.name === 'has') return a !== null;
      if (node.name === 'includes') return Array.isArray(a) && a.includes(b as string);
      if (node.name === 'due') return typeof a === 'string' && typeof b === 'number' ? due(a, b) : null;
      if (node.name === 'year') return typeof a === 'string' ? Number(a.slice(0, 4)) : null;
      if (node.name === 'years' || node.name === 'days') {
        if (typeof a !== 'string' || typeof b !== 'string') return null;
        return node.name === 'years' ? years(a, b) : Math.round((noon(b).getTime() - noon(a).getTime()) / 864e5);
      }
      const nums = args.map((v) => (typeof v === 'number' ? v : 0));
      if (node.name === 'min' || node.name === 'max') return Math[node.name](...nums);
      // Half a dollar goes up, away from zero, as on a tax form.
      if (node.name === 'round') return Math.sign(nums[0]) * Math.floor(Math.abs(nums[0]) + 0.5) + 0;
      return Math[node.name](nums[0]);
    }
    case 'table': {
      const a = go(node.a);
      if (a === undefined) return undefined;
      const n = typeof a === 'number' ? a : 0;
      if (node.of === 'lookup') return node.rows.reduce<number | null>((v, [from, value]) => (n >= from ? value : v), null);
      return exact(node.rows.reduce((t, [from, rate], i) => t + Math.max(0, Math.min(n, node.rows[i + 1]?.[0] ?? Infinity) - from) * rate, 0));
    }
    case 'two': {
      const a = go(node.a);
      if (node.sign === '&&' || node.sign === '||') {
        // One side can settle it before the other is known.
        const settles = node.sign === '||';
        if (a !== undefined && (a === true) === settles) return settles;
        const b = go(node.b);
        if (b !== undefined && (b === true) === settles) return settles;
        return a === undefined || b === undefined ? undefined : !settles;
      }
      const b = go(node.b);
      if (a === undefined || b === undefined) return undefined;
      if (node.sign === '===') return a !== null && a === b;
      if (node.sign === '!==') return a === null || a !== b;
      if (node.sign === '+' || node.sign === '-' || node.sign === '*' || node.sign === '/') {
        // An amount that does not apply counts as nothing, as a blank line on a form does.
        const [x, y] = [typeof a === 'number' ? a : 0, typeof b === 'number' ? b : 0];
        return exact(node.sign === '+' ? x + y : node.sign === '-' ? x - y : node.sign === '*' ? x * y : x / y);
      }
      if (a === null || b === null) return false;
      return node.sign === '<' ? a < b : node.sign === '<=' ? a <= b : node.sign === '>' ? a > b : a >= b;
    }
  }
}

/** `single 0 0.10, 12400 0.12`: a name, then each row's start and its value, going up. */
export function readTable(text: string): [string, Row[]] {
  const [, name, rest] = text.match(/^([A-Za-z]\w*)\s+([\s\S]+)$/) ?? [];
  const rows = rest?.split(',').map((row) => row.trim().split(/\s+/).map((n) => (/^-?\d+(\.\d+)?$/.test(n) ? Number(n) : NaN)) as Row);
  if (!rows || name in {} || rows.length > 200 || rows.some((row, i) => row.length !== 2 || row.some(Number.isNaN) || (i > 0 && row[0] <= rows[i - 1][0]))) throw new RuleProblem('@table is a name, then each row as where it starts and its value, going up: “single 0 0.10, 12400 0.12”.');
  return [name, rows];
}
export const tableText = (rows: Row[]) => rows.map((r) => r.join(' ')).join(', ');
