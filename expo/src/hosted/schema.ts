// The form as data: the published schema (schema/form.v1.json at the top of this repository). Types are the short way
// to write a form, and this is the same form in full, for a program to write, check or keep. Either one can be sent to
// America. `recordSchema` is the other half: a plain JSON Schema for what comes back.
import { AGREE, FACTS, FINISHES, LANGUAGES, LIMITS as MOST, plain, readType, refused, settle, TYPED, TypeProblem, UNREAD, WITH_IDENTITY, type Check, type Fact, type Field, type Finish, type Form, type Is, type Language, type Rule } from './types';
import { engineFor } from './graph';
import { readTable, RuleProblem, tableText } from './rules';

export const SCHEMA = 'https://slavingia.github.io/gsa/schema/form.v1.json';

type Told = { check: string; say: string };
type Json = {
  name: string; ask?: string; help?: string; optional?: true; when?: string; compute?: string; rules?: Told[]; by?: string; type: string;
  fact?: string; sample?: string; min?: number; max?: number; options?: (string | { value: string; then: Json[] })[]; then?: Json[];
  record?: string; photo?: true; agree?: true; fields?: Json[]; branch?: true; each?: string; single?: true;
};
export type FormJson = {
  $schema: string; name: string; form?: string; omb?: string; sign?: string; notice?: string; due?: string; without?: string;
  finish?: Finish; rules?: Told[]; signers?: { who: string; name: string; when?: string }[];
  fee?: { amount: string; to: string }; tables?: Record<string, [number, number][]>; languages?: Partial<Record<Language, Record<string, string>>>; fields: Json[];
};

const lean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;
const told = (checks?: Check[]): Told[] | undefined => (checks?.length ? checks.map(({ text, say }) => ({ check: text, say })) : undefined);

/** A form, written out as the schema has it. */
export function toSchema(form: Form): FormJson {
  // Version 1 of the schema has no word for it, and a form that lost it would be another form.
  if (form.facts) throw new Error('A form that asks the Fact Graph is not in the published schema');
  const one = (f: Field, by?: string): Json => {
    const name = f.path.slice(f.path.lastIndexOf('.') + 1);
    const base = { name, ask: f.worded ? f.ask : undefined, help: f.help, optional: f.optional ? (true as const) : undefined, when: f.when?.text, compute: f.compute?.text, rules: told(f.checks), by: f.by === by ? undefined : f.by };
    const all = (fields: Field[]) => fields.map((g) => one(g, f.by));
    const rest = ((): Omit<Json, 'name'> => {
      switch (f.kind) {
        case 'fact': return { type: 'fact', fact: f.fact };
        case 'typed': return { type: f.is, sample: f.sample, min: f.min ?? undefined, max: f.max ?? undefined };
        case 'yesno': return { type: 'yesno', agree: f.must, then: f.then.length ? all(f.then) : undefined };
        case 'one': return { type: 'choice', options: f.options.map((o, i) => (f.cases ? { value: o.value as string, then: all(f.cases[i]) } : (o.value as string))) };
        case 'many': return { type: 'choices', options: f.options.map((o) => o.value as string) };
        case 'document': return { type: 'document', photo: f.photo, record: f.record ?? undefined };
        case 'group': return { type: 'section', branch: f.quiet || undefined, fields: all(f.then) };
        case 'list': return { type: 'list', each: f.each, min: f.min, max: f.max, single: f.flat || undefined, fields: all(f.of) };
      }
    })();
    return lean({ ...base, ...rest });
  };
  return lean({
    $schema: SCHEMA, name: form.name, form: form.number ?? undefined, omb: form.omb ?? undefined, sign: form.sign ?? undefined, notice: form.notice ?? undefined, due: form.due ?? undefined, without: form.without ?? undefined,
    finish: form.finish === 'sealed' ? undefined : form.finish, rules: told(form.checks), signers: form.signers.length ? form.signers.map((s) => lean({ who: s.who, name: s.name.text, when: s.when?.text })) : undefined,
    fee: form.fee ? { amount: form.fee.amount.text, to: form.fee.to } : undefined, tables: Object.keys(form.tables).length ? form.tables : undefined, languages: Object.keys(form.languages).length ? form.languages : undefined,
    fields: form.fields.map((f) => one(f)),
  });
}

const LIMITS = { ...MOST, text: 400000, words: 4000, depth: 9 };
const TYPES = [...new Set(Object.values(TYPED).map((t) => t.is))] as Is[];
const KEYS: Record<string, string[]> = {
  fact: ['fact'], yesno: ['then', 'agree'], choice: ['options'], choices: ['options'], document: ['record', 'photo'], section: ['fields', 'branch'], list: ['fields', 'each', 'min', 'max', 'single'],
  ...Object.fromEntries(TYPES.map((t) => [t, ['sample', 'min', 'max']])),
};
const EVERY = ['name', 'ask', 'help', 'optional', 'when', 'compute', 'rules', 'by', 'type'];
const TOP = ['$schema', 'name', 'form', 'omb', 'sign', 'notice', 'due', 'without', 'finish', 'rules', 'signers', 'fee', 'tables', 'languages', 'fields'];

/** Reads a form written as data. It comes from outside, so everything is checked and nothing unknown is let through. */
export function fromSchema(text: string): Form {
  const bad = (why: string): never => { throw new TypeProblem(why, 1); };
  if (text.length > LIMITS.text) bad('This form is too long to read.');
  let given: unknown;
  try {
    given = JSON.parse(text);
  } catch {
    bad('This isn’t JSON that can be read.');
  }
  let count = 0;
  const object = (v: unknown, where: string, keys: string[]): Record<string, unknown> => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`${where} has to be an object.`);
    for (const k of Object.keys(v)) if (!keys.includes(k)) bad(`${where} has “${k}”, which the schema doesn’t.`);
    return v as Record<string, unknown>;
  };
  const words = (o: Record<string, unknown>, key: string, where: string): string | null => {
    const v = o[key];
    if (v === undefined) return null;
    if (typeof v !== 'string' || !v.trim() || v.length > LIMITS.words) return bad(`“${key}” in ${where} has to be words.`);
    return v;
  };
  const must = (o: Record<string, unknown>, key: string, where: string) => words(o, key, where) ?? bad(`${where} needs “${key}”.`);
  const array = (v: unknown, where: string, most: number): unknown[] => (Array.isArray(v) && v.length && v.length <= most ? v : bad(`${where} has to be a list of 1 to ${most}.`));
  const flag = (o: Record<string, unknown>, key: string, where: string) => (o[key] === undefined || o[key] === true ? o[key] === true : bad(`“${key}” in ${where} can only be true.`));
  const number = (o: Record<string, unknown>, key: string, where: string) => (o[key] === undefined ? null : typeof o[key] === 'number' && Number.isFinite(o[key]) ? (o[key] as number) : bad(`“${key}” in ${where} has to be a number.`));
  const rule = (t: string | null): Rule | undefined => (t === null ? undefined : { text: t, node: UNREAD });
  const rules = (v: unknown, where: string): Check[] => (v === undefined ? [] : array(v, `“rules” in ${where}`, LIMITS.checks).map((r) => {
    const o = object(r, `A rule in ${where}`, ['check', 'say']);
    return { text: must(o, 'check', 'a rule'), say: must(o, 'say', 'a rule'), node: UNREAD };
  }));
  const fields = (v: unknown, where: string, under: string, depth: number, listed: boolean): Field[] => {
    if (depth > LIMITS.depth) bad('These questions sit too deep inside one another.');
    const all = array(v, `“fields” in ${where}`, LIMITS.fields).map((f) => field(f, under, depth, listed));
    const seen = new Set<string>();
    for (const f of all) if (seen.has(f.path)) bad(`“${f.path}” is there twice.`); else seen.add(f.path);
    const branches = all.flatMap((f) => (f.kind === 'one' && f.cases ? [f.cases] : []));
    if (branches.length > 1) bad(`${where} has two questions that branch. Put each in a section of its own.`);
    // What an answer brings with it sits beside the question in the record, so it can't share a name with its neighbors.
    for (const f of branches.flat(2)) if (seen.has(f.path)) bad(`“${f.path}” is there twice.`);
    return all;
  };
  const options = (v: unknown, where: string) => {
    const all = array(v, `“options” in ${where}`, LIMITS.options);
    const values = all.map((o) => (typeof o === 'string' ? o : must(object(o, `An option in ${where}`, ['value', 'then']), 'value', 'an option')));
    if (values.some((t) => !t.trim()) || new Set(values).size !== values.length) bad(`“options” in ${where} has one that is empty or there twice.`);
    return { all, options: values.map((t) => ({ label: t, value: t })) };
  };
  function field(v: unknown, under: string, depth: number, listed: boolean): Field {
    const type = v && typeof v === 'object' && Object.hasOwn(v, 'type') ? (v as Json).type : undefined;
    if (typeof type !== 'string' || !Object.hasOwn(KEYS, type)) return bad(`A field under “${under || 'the form'}” has no type the schema knows.`);
    const o = object(v, 'A field', [...EVERY, ...KEYS[type]]);
    const name = must(o, 'name', 'a field');
    if (!/^[a-zA-Z]\w*$/.test(name) || name in {}) bad(`“${name}” can’t be a field’s name.`);
    if (++count > LIMITS.fields) bad('This form has too many questions.');
    const path = under ? `${under}.${name}` : name;
    const where = `“${path}”`;
    const ask = words(o, 'ask', where);
    const short = plain(name);
    const inner = (x: unknown, nowListed = listed) => fields(x, where, path, depth + 1, nowListed);
    const kind = ((): Distribute<Field> => {
      switch (type) {
        case 'fact': {
          const fact = must(o, 'fact', where);
          if (!Object.hasOwn(FACTS, fact)) bad(`There is no fact called ${fact}.`);
          const child = fact === 'ChildName' || fact === 'ChildBirthDate';
          if (child !== listed) bad(child ? `${fact} goes in a list.` : `${fact} is the person filling this in, so it can’t be in a list.`);
          return { kind: 'fact', fact: fact as Fact };
        }
        case 'yesno': if (flag(o, 'agree', where)) return o.then === undefined ? { kind: 'yesno', options: AGREE, then: [], must: true } : bad(`${where} can only be agreed to, so nothing follows it.`);
          return { kind: 'yesno', options: [{ label: 'Yes', value: true }, { label: 'No', value: false }], then: o.then === undefined ? [] : inner(o.then) };
        case 'choice': {
          const { all, options: list } = options(o.options, where);
          const branched = all.some((x) => typeof x !== 'string');
          if (branched && all.some((x) => typeof x === 'string')) bad(`“options” in ${where} are all words or all objects.`);
          const cases = branched ? all.map((x) => { const then = (x as { then?: unknown }).then; return then === undefined || (Array.isArray(then) && !then.length) ? [] : fields(then, where, under, depth + 1, listed); }) : null;
          return { kind: 'one', options: list, cases };
        }
        case 'choices': {
          const { all, options: list } = options(o.options, where);
          if (all.some((x) => typeof x !== 'string')) bad(`“options” in ${where} have to be words.`);
          return { kind: 'many', options: list };
        }
        case 'document': return { kind: 'document', record: words(o, 'record', where), ...(flag(o, 'photo', where) ? { photo: true as const } : {}) };
        case 'section': return { kind: 'group', quiet: flag(o, 'branch', where), then: inner(o.fields) };
        case 'list': {
          const [min, max] = [number(o, 'min', where) ?? 0, number(o, 'max', where) ?? LIMITS.list];
          if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max > LIMITS.list || min > max) bad(`${where} can hold 0 to ${LIMITS.list}.`);
          const of = inner(o.fields, true);
          const flat = flag(o, 'single', where);
          if (flat && (of.length !== 1 || of[0].kind !== 'typed' || of[0].path !== `${path}.value`)) bad(`A “single” list, like ${where}, has one typed field called “value”.`);
          return { kind: 'list', flat, each: words(o, 'each', where) ?? short, min, max, of };
        }
        default: {
          const is = type as Is;
          return { kind: 'typed', is, sample: words(o, 'sample', where) ?? Object.values(TYPED).find((t) => t.is === is)!.sample, min: number(o, 'min', where), max: number(o, 'max', where) };
        }
      }
    })();
    const made = { path, short, ask: ask ?? `${short}?`, worded: ask !== null, optional: flag(o, 'optional', where), ...kind } as Field;
    if (made.optional && (made.kind === 'list' || made.kind === 'group')) bad(`${where} can’t be optional. Use “when”, or an empty list.`);
    const [help, when, compute, checks] = [words(o, 'help', where), rule(words(o, 'when', where)), rule(words(o, 'compute', where)), rules(o.rules, where)];
    if (help) made.help = help;
    if (when) made.when = when;
    if (compute) made.compute = compute;
    if (checks.length) made.checks = checks;
    if (o.by !== undefined) made.by = must(o, 'by', where);
    refused(made, name, 1);
    return made;
  }
  const pairs = <T>(v: unknown, where: string, each: (key: string, value: unknown) => T): Record<string, T> => {
    if (v === undefined) return {};
    if (!v || typeof v !== 'object' || Array.isArray(v) || Object.hasOwn(v, '__proto__')) return bad(`${where} has to be an object.`);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, each(k, x)]));
  };
  const top = object(given, 'The form', TOP);
  if (top.$schema !== SCHEMA) bad(`“$schema” has to be ${SCHEMA}.`);
  const finish = words(top, 'finish', 'the form') ?? 'sealed';
  if (!(FINISHES as readonly string[]).includes(finish)) bad(`“finish” is one of ${FINISHES.join(', ')}.`);
  const say = (key: string) => words(top, key, 'the form');
  return settle({
    name: must(top, 'name', 'The form'), number: say('form'), omb: say('omb'), sign: say('sign'), without: say('without'), notice: say('notice'), due: say('due'), finish: finish as Finish,
    checks: rules(top.rules, 'the form'),
    signers: top.signers === undefined ? [] : array(top.signers, '“signers”', LIMITS.signers).map((s) => {
      const o = object(s, 'A signer', ['who', 'name', 'when']);
      return { who: must(o, 'who', 'a signer'), name: rule(must(o, 'name', 'a signer'))!, when: rule(words(o, 'when', 'a signer')) ?? null };
    }),
    fee: ((f) => f && { amount: rule(must(f, 'amount', 'the fee'))!, to: must(f, 'to', 'the fee') })(top.fee === undefined ? null : object(top.fee, 'The fee', ['amount', 'to'])),
    tables: pairs(top.tables, '“tables”', (name, rows) => {
      if (!Array.isArray(rows) || rows.some((row) => !Array.isArray(row) || row.some((n) => typeof n !== 'number'))) return bad(`The table ${name} has to be rows of two numbers.`);
      // One reader for both ways of writing it.
      try {
        return readTable(`${name} ${tableText(rows)}`)[1];
      } catch (e) {
        return bad(e instanceof RuleProblem ? e.message : `The table ${name} can’t be read.`);
      }
    }),
    languages: pairs(top.languages, '“languages”', (l, all) => (Object.hasOwn(LANGUAGES, l) ? pairs(all, `The words in ${l}`, (_, w) => (typeof w === 'string' && w.trim() && w.length <= LIMITS.words ? w : bad(`Something in ${l} isn’t words.`))) : bad(`“${l}” isn’t a language America has.`))),
    fields: fields(top.fields, 'the form', '', 1, false),
  }, 1);
}
type Distribute<T> = T extends unknown ? Omit<T, 'path' | 'ask' | 'short' | 'worded' | 'optional' | 'help' | 'when' | 'compute' | 'checks'> : never;

/** Either way of writing a form: types, or the schema's JSON. */
export function readForm(source: string): Form {
  const form = source.trimStart().startsWith('{') ? fromSchema(source) : readType(source);
  // Tax returns are off, whoever gives the type. The `taxReturns` flag loads the IRS's engine, and that turns them on.
  if (isReturn(form) && !engineFor('irs-2026')) throw new TypeProblem('Tax returns are turned off.', 1);
  return form;
}
/** A tax return, by the number the form gives itself. A request for more time names the return in its choices, not here. */
const isReturn = (form: Form) => /\b(1040|1041|1065|1120|706|709|720|94[0-5]|990|2290)\b/.test(form.number ?? '');

/** A JSON Schema for the record a form gives back. It says the shape. The rules and sums are in the form, and `readRecord` holds them. */
export function recordSchema(form: Form): object {
  const text = (max = 200) => ({ type: 'string', minLength: 1, maxLength: max });
  const typed = (is: Is | 'identity', min: number | null, max: number | null, computed: boolean) => {
    const range = lean({ minimum: min ?? (is === 'dollars' && !computed ? 0 : undefined), maximum: max ?? undefined });
    switch (is) {
      case 'text': return { type: 'string', minLength: min ?? 1, maxLength: max ?? 200 };
      case 'long': return { type: 'string', minLength: min ?? 1, maxLength: max ?? 4000 };
      case 'email': return { ...text(), format: 'email' };
      case 'phone': return { ...text(25), pattern: '^[+\\d][\\d ().-]{5,24}$' };
      case 'date': return { type: 'string', format: 'date' };
      case 'month': return { type: 'string', pattern: '^\\d{4}-\\d\\d$' };
      case 'year': return { type: 'integer', minimum: min ?? 1850, maximum: max ?? 2199 };
      case 'time': return { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' };
      case 'ein': return { type: 'string', pattern: '^\\d\\d-\\d{7}$' };
      case 'ssn': return { type: 'string', pattern: '^\\d{3}-\\d\\d-\\d{4}$' };
      case 'bank': return { type: 'string', pattern: '^\\d{9} \\d{4,17}$', description: 'The routing number, a space, and the account number.' };
      case 'identity': return { const: WITH_IDENTITY };
      default: return { type: 'number', ...range };
    }
  };
  const object = (fields: Field[]): Record<string, unknown> => {
    const branch = fields.find((f) => f.kind === 'one' && f.cases);
    if (branch?.kind === 'one' && branch.cases) {
      const others = fields.filter((f) => f !== branch);
      // One whole shape for each answer, with the questions it brings.
      const sides = branch.options.map((o, i) => object([...others, { ...branch, options: [o], cases: null }, ...branch.cases![i]]));
      return { oneOf: branch.when ? [...sides, object(others)] : sides };
    }
    return plainObject(fields);
  };
  const plainObject = (fields: Field[]) => ({
    type: 'object', additionalProperties: false,
    properties: Object.fromEntries(fields.map((f) => [last(f), value(f)])),
    required: fields.filter((f) => !f.optional && !f.when && !f.compute).map(last),
  });
  const last = (f: Field) => f.path.slice(f.path.lastIndexOf('.') + 1);
  const value = (f: Field): object => {
    const title = f.ask;
    switch (f.kind) {
      case 'fact': return { title, ...typed(FACTS[f.fact].is, null, null, false) };
      case 'typed': return { title, ...typed(f.is, f.min, f.max, !!f.compute) };
      case 'yesno': return f.must ? { title, const: true } : f.then.length ? { title, anyOf: [{ const: false }, object(f.then)] } : { title, type: 'boolean' };
      case 'one': return { title, enum: f.options.map((o) => o.value) };
      case 'many': return { title, type: 'array', minItems: 1, uniqueItems: true, items: { enum: f.options.map((o) => o.value) } };
      case 'document': return { title, type: 'object', additionalProperties: false, required: ['name', 'sha256'], properties: { name: text(), sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' } } };
      case 'group': return { title, ...object(f.then) };
      case 'list': return { title, type: 'array', minItems: f.min, maxItems: f.max, items: f.flat ? value(f.of[0]) : object(f.of) };
    }
  };
  return { $schema: 'http://json-schema.org/draft-07/schema#', title: form.name, ...object(form.fields) };
}
