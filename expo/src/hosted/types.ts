// A form, from nothing but its types. An agency writes the TypeScript type of the record it wants to receive, and this
// reads that type into questions, works out which the wallet already answers, and checks a finished record against it
// (Sahil, 2027-01-01: “Just give us types and that’s all that’s needed to accept a form. Our agent does the rest.”,
// then “Support more complex forms to ensure it can support any form”). The type comes from outside, so it is read,
// never run: a small part of the language, and a plain reason for the rest.

/**
 * Facts a wallet may hold about the person filling the form in. A type that names one is filled in when the wallet
 * has it, and asked when it does not. ChildName and ChildBirthDate go in a list, which starts with the children held.
 */
export const FACTS = {
  FullName: { source: 'From your verified ID', is: 'text' },
  BirthDate: { source: 'From your verified ID', is: 'date' },
  MailingAddress: { source: 'You confirmed it by mail', is: 'text' },
  SpouseName: { source: 'From your marriage record', is: 'text' },
  MarriageDate: { source: 'From your marriage record', is: 'date' },
  ServiceBranch: { source: 'From the Department of Defense', is: 'text' },
  DischargeType: { source: 'From the National Archives', is: 'text' },
  ChildName: { source: 'From Family', is: 'text' },
  ChildBirthDate: { source: 'From Family', is: 'date' },
} as const;
export type Fact = keyof typeof FACTS;
export type Known = Partial<Record<Exclude<Fact, 'ChildName' | 'ChildBirthDate'>, string>> & { children?: { ChildName: string; ChildBirthDate: string }[] };
const OF_A_CHILD: readonly string[] = ['ChildName', 'ChildBirthDate'];

/** What a person types, and a sample to put in its place, because nothing real is typed in this prototype. */
export const TYPED = {
  string: { is: 'text', sample: 'Sample answer' },
  LongText: { is: 'long', sample: 'A longer sample answer.' },
  PersonName: { is: 'text', sample: 'Morgan Lee' },
  Address: { is: 'text', sample: '12 Sample St, Ogden, UT 84401' },
  Email: { is: 'email', sample: 'jordan@example.com' },
  Phone: { is: 'phone', sample: '801-555-0142' },
  Date: { is: 'date', sample: '06/01/2026' },
  Month: { is: 'month', sample: '06/2010' },
  Year: { is: 'year', sample: '2025' },
  Dollars: { is: 'dollars', sample: '420' },
  number: { is: 'number', sample: '2' },
} as const;
export type Is = (typeof TYPED)[keyof typeof TYPED]['is'];

/** A document sent with the form: its name and its SHA-256. The document itself travels beside the record. */
export type DocRef = { name: string; sha256: string };
export type Value = string | number | boolean | null | string[] | DocRef;
export type Option = { label: string; value: string | boolean };
export type Field = {
  /** Where the answer goes in the record. `worked.pay` is `pay`, asked when `worked` is yes; `children.0.name` is in a list. */
  path: string;
  /** The question, in the agency's words, or made from the field's name when it gave none. */
  ask: string;
  /** The same thing as a label on the review and at the agency's desk. */
  short: string;
  worded: boolean;
  optional: boolean;
} & (
  | { kind: 'fact'; fact: Fact }
  | { kind: 'typed'; is: Is; sample: string; min: number | null; max: number | null }
  | { kind: 'yesno'; options: Option[]; then: Field[] }
  /** `cases` are the questions each choice brings with it, beside it in the record. */
  | { kind: 'one'; options: Option[]; cases: Field[][] | null }
  | { kind: 'many'; options: Option[] }
  | { kind: 'document'; record: string | null }
  | { kind: 'group'; then: Field[]; quiet: boolean }
  /** As many as the person has. `flat` is a list of single answers and not of records. */
  | { kind: 'list'; of: Field[]; flat: boolean; each: string; min: number; max: number }
);
export type Form = {
  name: string;
  /** The form's own number, and the OMB number a federal form has to show. */
  number: string | null;
  omb: string | null;
  /** What a person agrees to when they sign. A type cannot say this, so the agency has to write it. */
  sign: string | null;
  /** What the agency's own form asks that this one does not. */
  without: string | null;
  fields: Field[];
};

export class TypeProblem extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

/** The longest type read, the most questions in one, and how far questions sit inside one another. */
const LIMITS = { text: 30000, fields: 250, options: 70, depth: 8, list: 25 };
const YES_NO: Option[] = [{ label: 'Yes', value: true }, { label: 'No', value: false }];
/** Asked for by name, these are refused, whatever their type: nobody should learn to type them into a form like this. */
const NEVER = /ssn|socialsecurity(number|no)?$|password|passcode|pin(code|number)?$|accountnumber|routingnumber|cardnumber/;

type Token = { kind: 'doc' | 'word' | 'text' | 'mark'; text: string; line: number };

function tokens(source: string): Token[] {
  const out: Token[] = [];
  const reader = /\/\*\*([\s\S]*?)\*\/|\/\*[\s\S]*?\*\/|\/\/[^\n]*|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|([A-Za-z_$][\w$]*)|([{}[\]()|:;,=?<>&])|(\s+)|([\s\S])/g;
  let line = 1;
  for (const m of source.matchAll(reader)) {
    const quoted = m[2] ?? m[3];
    if (m[1] !== undefined) out.push({ kind: 'doc', text: m[1], line });
    else if (quoted !== undefined) out.push({ kind: 'text', text: quoted.replace(/\\(.)/g, '$1'), line });
    else if (m[4]) out.push({ kind: 'word', text: m[4], line });
    else if (m[5]) out.push({ kind: 'mark', text: m[5], line });
    else if (m[7]) throw new TypeProblem(`“${m[7]}” isn’t part of a type.`, line);
    line += m[0].split('\n').length - 1;
  }
  return out;
}

/** A comment, as its words and its @tags. */
function read(doc: string) {
  const lines = doc.split('\n').map((l) => l.replace(/^\s*\*?\s?/, '').trim()).filter(Boolean);
  const tags = new Map<string, string>();
  const words: string[] = [];
  let tag: string | null = null;
  for (const line of lines) {
    const found = line.match(/^@(\w+)\s*(.*)$/);
    if (found) tags.set((tag = found[1]), found[2]);
    else if (tag) tags.set(tag, `${tags.get(tag)} ${line}`.trim());
    else words.push(line);
  }
  return { words: words.join(' '), tags };
}
type Doc = ReturnType<typeof read>;

/** `filedBefore` as a person would say it: “Filed before”. */
export function plain(name: string) {
  const words = name.replace(/_+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
const single = (words: string) => (words === 'Children' ? 'Child' : words.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'));

type Shape = { texts: string[]; words: string[]; objects: Field[][]; list: Shape | null; line: number };
const nothing = { texts: [], words: [], objects: [], list: null };

export function readType(source: string): Form {
  if (source.length > LIMITS.text) throw new TypeProblem('This type is too long to read.', 1);
  const all = tokens(source);
  const end: Token = { kind: 'mark', text: '', line: all[all.length - 1]?.line ?? 1 };
  let at = 0;
  let count = 0;
  const named = new Map<string, number>();
  const peek = () => all[at] ?? end;
  const is = (text: string) => peek().kind !== 'text' && peek().kind !== 'doc' && peek().text === text;
  const take = (text: string) => {
    if (!is(text)) return false;
    at++;
    return true;
  };
  const need = (text: string) => {
    if (!take(text)) throw new TypeProblem(`Expected “${text}” here.`, peek().line);
  };
  const doc = () => {
    let found = '';
    while (peek().kind === 'doc') found = all[at++].text;
    return read(found);
  };
  const word = () => {
    if (peek().kind !== 'word') throw new TypeProblem('Expected a name here.', peek().line);
    return all[at++];
  };

  function one(path: string, depth: number): Shape {
    const { line } = peek();
    if (depth > LIMITS.depth) throw new TypeProblem('These questions sit too deep inside one another.', line);
    let shape: Shape;
    if (take('(')) {
      shape = union(path, depth);
      need(')');
    } else if (is('{')) shape = { ...nothing, objects: [members(path, depth + 1)], line };
    else if (peek().kind === 'text') shape = { ...nothing, texts: [all[at++].text], line };
    else {
      const { text } = word();
      const where = named.get(text);
      if (where !== undefined) {
        // A type with a name of its own, written once and used here.
        const back = at;
        at = where;
        shape = union(path, depth + 1);
        at = back;
      } else shape = { ...nothing, words: [text], line };
    }
    while (take('[')) {
      need(']');
      if (shape.list) throw new TypeProblem('A list of lists isn’t something a person can answer.', line);
      shape = { ...nothing, list: shape, line };
    }
    return shape;
  }

  function union(path: string, depth: number): Shape {
    take('|');
    const parts = [one(path, depth)];
    while (take('|')) {
      // Each side of an “or” may have its own comment. It reads as a note to the next programmer, not a question.
      while (peek().kind === 'doc') at++;
      parts.push(one(path, depth));
    }
    if (parts.length === 1) return parts[0];
    if (parts.some((p) => p.list)) throw new TypeProblem('Put the choices in brackets: (\'A\' | \'B\')[].', parts[0].line);
    return { texts: parts.flatMap((p) => p.texts), words: parts.flatMap((p) => p.words), objects: parts.flatMap((p) => p.objects), list: null, line: parts[0].line };
  }

  function field(under: string, depth: number): Field {
    const said = doc();
    const name = word();
    if (!/^[a-zA-Z]\w*$/.test(name.text) || name.text in {}) throw new TypeProblem(`“${name.text}” can’t be a field’s name.`, name.line);
    if (NEVER.test(name.text.toLowerCase().replace(/_/g, ''))) throw new TypeProblem(`America doesn’t ask people to type “${plain(name.text).toLowerCase()}”. Leave it out and say so with @without.`, name.line);
    if (++count > LIMITS.fields) throw new TypeProblem('This type has too many questions for one form.', name.line);
    const path = under ? `${under}.${name.text}` : name.text;
    const optional = take('?');
    need(':');
    return make(path, name.text, union(path, depth), said, optional);
  }

  function make(path: string, name: string, shape: Shape, said: Doc, optional: boolean): Field {
    const short = plain(name);
    const base = { path, short, ask: said.words || `${short}?`, worded: !!said.words, optional };
    return { ...base, ...kindOf(shape, name, path, base, said) };
  }

  const number = (said: Doc, tag: string, line: number) => {
    const given = said.tags.get(tag);
    if (given === undefined) return null;
    if (!/^-?\d+(\.\d+)?$/.test(given)) throw new TypeProblem(`@${tag} has to be a number.`, line);
    return Number(given);
  };

  function kindOf(shape: Shape, name: string, path: string, base: Pick<Field, 'ask' | 'short' | 'worded' | 'optional'>, said: Doc) {
    const { texts, words, objects, list, line } = shape;
    const bounds = { min: number(said, 'min', line), max: number(said, 'max', line) };
    if (list) {
      if (list.texts.length && !list.words.length && !list.objects.length) return { kind: 'many' as const, options: choices(list) };
      if (base.optional) throw new TypeProblem(`“${name}” is a list, and an empty list already means none.`, line);
      const flat = list.objects.length !== 1 || list.words.length > 0 || list.texts.length > 0;
      const each = said.tags.get('each') || single(base.short);
      const of = flat ? [make(`${path}.value`, 'value', list, { words: each, tags: new Map() }, false)] : list.objects[0];
      if (flat && of[0].kind !== 'typed') throw new TypeProblem(`America can’t ask for a list of these in “${name}”.`, line);
      return { kind: 'list' as const, flat, each, min: Math.max(0, bounds.min ?? 0), max: Math.min(LIMITS.list, bounds.max ?? LIMITS.list), of: outsiders(of, line) };
    }
    if (texts.length && !words.length && !objects.length) return { kind: 'one' as const, options: choices(shape), cases: null };
    if (!texts.length && !objects.length) {
      if ((words.length === 1 && words[0] === 'boolean') || (words.length === 2 && words.includes('true') && words.includes('false'))) return { kind: 'yesno' as const, options: YES_NO, then: [] };
      if (words.length === 1) {
        const [w] = words;
        if (Object.hasOwn(FACTS, w)) return { kind: 'fact' as const, fact: w as Fact };
        if (w === 'Document') return { kind: 'document' as const, record: said.tags.get('record') ?? null };
        if (Object.hasOwn(TYPED, w)) {
          const how = TYPED[w as keyof typeof TYPED];
          return { kind: 'typed' as const, is: how.is, sample: said.tags.get('sample') || how.sample, ...bounds };
        }
        throw new TypeProblem(`America doesn’t know the type ${w}.`, line);
      }
    }
    if (!texts.length && objects.length === 1) {
      if (!words.length) return { kind: 'group' as const, then: objects[0], quiet: false };
      if (words.length === 1 && words[0] === 'false') return { kind: 'yesno' as const, options: YES_NO, then: objects[0] };
    }
    if (!texts.length && !words.length && objects.length > 1) return { kind: 'group' as const, quiet: true, then: [branches(objects, name, base, line)] };
    throw new TypeProblem(`America can’t turn the type of “${name}” into a question.`, line);
  }

  function choices({ texts, line }: Shape): Option[] {
    if (new Set(texts).size !== texts.length) throw new TypeProblem('The same choice is there twice.', line);
    if (texts.length > LIMITS.options) throw new TypeProblem('That’s too many choices for one question.', line);
    return texts.map((t) => ({ label: t, value: t }));
  }

  /** `{ status: 'Married'; … } | { status: 'Single' }`: one question, and each answer brings its own. */
  function branches(objects: Field[][], name: string, base: Pick<Field, 'ask' | 'short' | 'worded'>, line: number): Field {
    const key = objects[0].find((f) => f.kind === 'one' && !f.cases && !f.optional && objects.every((o) => o.some((g) => g.path === f.path && g.kind === 'one' && !g.cases && !g.optional)))?.path;
    if (!key) throw new TypeProblem(`Each side of “${name}” needs the same field with its own choice, like status: 'Married'.`, line);
    const options: Option[] = [];
    const cases: Field[][] = [];
    let own: Field | null = null;
    for (const side of objects) {
      const told = side.find((f) => f.path === key)!;
      if (told.kind !== 'one') continue;
      own ??= told;
      for (const option of told.options) {
        if (options.some((o) => o.value === option.value)) throw new TypeProblem('The same choice is there twice.', line);
        options.push(option);
        cases.push(side.filter((f) => f !== told));
      }
    }
    if (options.length > LIMITS.options) throw new TypeProblem('That’s too many choices for one question.', line);
    const words = own!.worded ? own! : { ...own!, ask: base.ask, short: base.short, worded: base.worded };
    return { path: key, ask: words.ask, short: words.short, worded: words.worded, optional: false, kind: 'one', options, cases };
  }

  /** Inside a list, a fact about the person filling the form in would be wrong: each item is someone or something else. */
  function outsiders(fields: Field[], line: number): Field[] {
    for (const f of inside(fields)) if (f.kind === 'fact' && !OF_A_CHILD.includes(f.fact)) throw new TypeProblem(`${f.fact} is the person filling this in. In a list, use ${FACTS[f.fact].is === 'date' ? 'Date' : f.fact === 'MailingAddress' ? 'Address' : 'PersonName'}.`, line);
    return fields;
  }

  function members(under: string, depth: number): Field[] {
    need('{');
    const fields: Field[] = [];
    while (!is('}')) {
      if (at >= all.length) throw new TypeProblem('The type stops before its closing “}”.', end.line);
      const { line } = peek();
      const next = field(under, depth);
      if (fields.some((f) => f.path === next.path)) throw new TypeProblem(`“${next.path}” is there twice.`, line);
      fields.push(next);
      if (!take(';') && !take(',') && !is('}') && at < all.length && peek().kind !== 'doc' && peek().kind !== 'word') throw new TypeProblem('Expected “;” here.', peek().line);
      // A comment after the last field belongs to nothing.
      while (peek().kind === 'doc' && (!all[at + 1] || (all[at + 1].kind === 'mark' && all[at + 1].text === '}'))) at++;
    }
    need('}');
    return fields;
  }

  /** Where each type in the text begins. The first is the form, and the rest are parts it uses by name. */
  function declarations() {
    const found: { said: Doc; name: string; line: number; body: number; stop: number }[] = [];
    while (at < all.length || !found.length) {
      const said = doc();
      take('export');
      const interfaced = take('interface');
      if (!interfaced) {
        if (found.length && !is('type')) throw new TypeProblem('Expected another type here, or nothing.', peek().line);
        need('type');
      }
      const name = word();
      if (!interfaced) need('=');
      if (found.some((f) => f.name === name.text) || Object.hasOwn(FACTS, name.text) || Object.hasOwn(TYPED, name.text) || ['Document', 'boolean', 'true', 'false'].includes(name.text)) throw new TypeProblem(`There is already a type called ${name.text}.`, name.line);
      found.push({ said, name: name.text, line: name.line, body: at, stop: 0 });
      let open = 0;
      // On to the next one: past this one's brackets, to its “;” or to a word that starts another.
      while (at < all.length) {
        const t = peek();
        if (t.kind === 'mark' && '{(['.includes(t.text)) open++;
        else if (t.kind === 'mark' && '})]'.includes(t.text)) open--;
        else if (!open && t.kind === 'mark' && t.text === ';') { at++; break; }
        else if (!open && at > found[found.length - 1].body && (t.kind === 'doc' || (t.kind === 'word' && ['type', 'interface', 'export'].includes(t.text) && all[at + 1]?.kind === 'word'))) break;
        at++;
      }
      found[found.length - 1].stop = at;
      while (peek().kind === 'doc' && all.slice(at).every((t) => t.kind === 'doc')) at++;
    }
    return found;
  }

  const ended = (stop: number) => {
    if (at < stop) take(';');
    if (at < stop) throw new TypeProblem('Expected another type here, or nothing.', peek().line);
  };
  const [main, ...parts] = declarations();
  for (const part of parts) named.set(part.name, part.body);
  at = main.body;
  const fields = members('', 1);
  ended(main.stop);
  if (!fields.length) throw new TypeProblem('This type has nothing to ask.', main.line);
  // A part nobody uses is still read, so a mistake in it is not found out later.
  for (const part of parts) {
    at = part.body;
    union('x', 1);
    ended(part.stop);
  }
  const tag = (key: string) => main.said.tags.get(key) || null;
  return { name: main.said.words || plain(main.name), number: tag('form'), omb: tag('omb'), sign: tag('sign'), without: tag('without'), fields };
}

/** Every question a set of fields can lead to, whatever is answered. */
function inside(fields: Field[]): Field[] {
  return fields.flatMap((f) => [f, ...('then' in f ? inside(f.then) : 'of' in f ? inside(f.of) : f.kind === 'one' && f.cases ? inside(f.cases.flat()) : [])]);
}

/** Every question a form could ask, if everything applied. A list counts once. */
export const every = (fields: Field[]) => inside(fields).filter((f) => f.kind !== 'group');

/** The type with every comment taken out: what is left when an agency gives the types and nothing else. */
export const bare = (source: string) => source.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n?/gm, '');

export type Answers = Record<string, Value>;
type Listed = Extract<Field, { kind: 'list' }>;

const moved = (field: Field, from: string, to: string): Field => {
  const go = (fields: Field[]) => fields.map((f) => moved(f, from, to));
  const next = { ...field, path: to + field.path.slice(from.length) };
  if ('then' in next) return { ...next, then: go(next.then) };
  if ('of' in next) return { ...next, of: go(next.of) };
  return next.kind === 'one' && next.cases ? { ...next, cases: next.cases.map(go) } : next;
};
/** The questions of one item of a list. */
const item = (list: Listed, i: number) => list.of.map((f) => moved(f, list.path, `${list.path}.${i}`));

/** How many a list has, and whether the person has said that is all. */
export const howMany = (list: Field, answers: Answers) => (typeof answers[list.path] === 'number' ? (answers[list.path] as number) : 0);
const ALL = '#all';
export const thatsAll = (list: Field, answers: Answers) => answers[list.path + ALL] === true;
export const setAll = (list: Field, answers: Answers, all: boolean): Answers => ({ ...answers, [list.path]: howMany(list, answers), [list.path + ALL]: all });
export const addItem = (list: Field, answers: Answers): Answers => ({ ...answers, [list.path]: howMany(list, answers) + 1, [list.path + ALL]: false });
/** Takes one out, and the ones after it move up. */
export function dropItem(list: Field, answers: Answers, i: number): Answers {
  const next: Answers = {};
  for (const [path, value] of Object.entries(answers)) {
    const [, n, rest] = path.startsWith(`${list.path}.`) ? path.slice(list.path.length).match(/^\.(\d+)(.*)$/) ?? [] : [];
    if (n === undefined || Number(n) < i) next[path] = value;
    else if (Number(n) > i) next[`${list.path}.${Number(n) - 1}${rest}`] = value;
  }
  return { ...next, [list.path]: Math.max(0, howMany(list, answers) - 1) };
}

/** What a form looks like with the answers so far: its headings and its questions, in order. */
export type Entry = { at: 'section'; path: string; title: string; item?: { list: Field; i: number } } | { at: 'field'; field: Field };
export function outline(fields: Field[], answers: Answers): Entry[] {
  return fields.flatMap((f): Entry[] => {
    if (f.kind === 'group') return f.quiet ? outline(f.then, answers) : [{ at: 'section', path: f.path, title: f.worded ? f.ask : f.short }, ...outline(f.then, answers)];
    if (f.kind === 'list') {
      const items = Array.from({ length: howMany(f, answers) }, (_, i): Entry[] => [{ at: 'section', path: `${f.path}.${i}`, title: `${f.each} ${i + 1}`, item: { list: f, i } }, ...outline(item(f, i), answers)]);
      return [...items.flat(), { at: 'field', field: f }];
    }
    const more = f.kind === 'yesno' && answers[f.path] === true ? f.then : f.kind === 'one' && f.cases ? f.cases[f.options.findIndex((o) => o.value === answers[f.path])] ?? [] : [];
    return [{ at: 'field', field: f }, ...outline(more, answers)];
  });
}

/** The questions that apply, in order, given the answers so far. One inside a “yes” is there only after the yes. */
export const applying = (fields: Field[], answers: Answers): Field[] => outline(fields, answers).flatMap((e) => (e.at === 'field' ? [e.field] : []));

const real = (iso: string) => {
  const day = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso) && iso >= '1850' && iso < '2200';
};
function typedFits(is: Is, value: unknown, min: number | null, max: number | null): boolean {
  if (is === 'dollars' || is === 'number' || is === 'year') {
    if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e12) return false;
    if (is === 'dollars' && Math.abs(value * 100 - Math.round(value * 100)) > 1e-4) return false;
    if (is === 'year' && (!Number.isInteger(value) || value < 1850 || value >= 2200)) return false;
    return value >= (min ?? (is === 'dollars' ? 0 : -1e12)) && value <= (max ?? 1e12);
  }
  if (typeof value !== 'string' || value !== value.trim() || !value) return false;
  switch (is) {
    case 'text': return value.length <= (max ?? 200) && value.length >= (min ?? 1) && !/[\n\r]/.test(value);
    case 'long': return value.length <= (max ?? 4000) && value.length >= (min ?? 1);
    case 'email': return value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    case 'phone': return /^[+\d][\d ().-]{5,24}$/.test(value) && (value.match(/\d/g)?.length ?? 0) >= 7;
    case 'date': return /^\d{4}-\d\d-\d\d$/.test(value) && real(value);
    case 'month': return /^\d{4}-\d\d$/.test(value) && real(`${value}-01`);
  }
}

/** What someone typed, as the value it stands for, or undefined while it is not one yet. */
export function understood(field: Field, text: string): Value | undefined {
  const { is, min, max } = field.kind === 'typed' ? field : { is: field.kind === 'fact' ? FACTS[field.fact].is : ('text' as const), min: null, max: null };
  const words = text.trim();
  let value: string | number = words;
  if (is === 'date') {
    const [, m, d, y] = words.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ?? [];
    value = y ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : '';
  } else if (is === 'month') {
    const [, m, y] = words.match(/^(\d{1,2})\/(\d{4})$/) ?? [];
    value = y ? `${y}-${m.padStart(2, '0')}` : '';
  } else if (is === 'dollars' || is === 'number' || is === 'year') {
    const clean = words.replace(/^\$/, '').replace(/,(?=\d{3}(\D|$))/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(clean)) return undefined;
    value = Number(clean);
  }
  return typedFits(is, value, min, max) ? value : undefined;
}
/** The other way: a value as the person would have typed it. */
export function asTyped(field: Field, value: Value | undefined): string {
  if (value === undefined || value === null || typeof value === 'object') return '';
  const is = field.kind === 'typed' ? field.is : field.kind === 'fact' ? FACTS[field.fact].is : 'text';
  if (is === 'date') return `${value}`.replace(/^(\d+)-(\d+)-(\d+)$/, '$2/$3/$1');
  return is === 'month' ? `${value}`.replace(/^(\d+)-(\d+)$/, '$2/$1') : `${value}`;
}

export function fits(field: Field, value: Value | undefined): boolean {
  if (value === undefined) return false;
  if (value === null) return field.optional;
  switch (field.kind) {
    case 'fact': return typedFits(FACTS[field.fact].is, value, null, null);
    case 'typed': return typedFits(field.is, value, field.min, field.max);
    case 'many': return Array.isArray(value) && value.length > 0 && new Set(value).size === value.length && value.every((v) => field.options.some((o) => o.value === v));
    case 'yesno': return typeof value === 'boolean';
    case 'one': return field.options.some((o) => o.value === value);
    case 'document': return typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 2 && typeof value.name === 'string' && !!value.name && value.name.length <= 200 && /^[0-9a-f]{64}$/.test(value.sha256);
    case 'list': return typeof value === 'number' && Number.isInteger(value) && value >= field.min && value <= field.max;
    case 'group': return false;
  }
}

/** What a person still has to answer. A list waits until they say that is all of them. */
export const left = (form: Form, answers: Answers) => applying(form.fields, answers).filter((f) => !fits(f, answers[f.path]) || (f.kind === 'list' && !thatsAll(f, answers)));

export type Plain = { [key: string]: string | number | boolean | DocRef | Plain | (string | number | Plain)[] };
const nameOf = (f: Field) => f.path.slice(f.path.lastIndexOf('.') + 1);

/** The record the agency asked for: exactly its type, and nothing it did not ask about. */
export function record(form: Form, answers: Answers): Plain {
  const build = (fields: Field[]): Plain => Object.fromEntries(fields.flatMap((f): [string, Plain[string]][] => {
    const key = nameOf(f);
    if (f.kind === 'group') return [[key, build(f.then)]];
    const value = answers[f.path];
    if (!fits(f, value)) throw new Error(`${f.path} has no answer`);
    if (f.kind === 'list') return [[key, Array.from({ length: value as number }, (_, i) => { const one = build(item(f, i)); return f.flat ? (one.value as string | number) : one; })]];
    if (value === null) return [];
    if (f.kind === 'yesno' && value === true && f.then.length) return [[key, build(f.then)]];
    const more = f.kind === 'one' && f.cases ? Object.entries(build(f.cases[f.options.findIndex((o) => o.value === value)])) : [];
    return [[key, value as Plain[string]], ...more];
  }));
  return build(form.fields);
}

/** Reads a record back into answers, or null when it is not exactly of this type. The agency's side runs this. */
export function readRecord(form: Form, given: unknown): Answers | null {
  const answers: Answers = {};
  const walk = (fields: Field[], from: unknown): boolean => {
    if (!from || typeof from !== 'object' || Array.isArray(from)) return false;
    const has = from as Record<string, unknown>;
    // A choice that brings questions puts them beside itself, so they count as this object's own.
    const mine = fields.flatMap((f) => [f, ...(f.kind === 'one' && f.cases ? f.cases[f.options.findIndex((o) => o.value === has[nameOf(f)])] ?? [] : [])]);
    const names = mine.map(nameOf);
    if (Object.keys(has).some((k) => !names.includes(k))) return false;
    return mine.every((f, i) => {
      const value = Object.hasOwn(has, names[i]) ? has[names[i]] : undefined;
      if (f.kind === 'group') return walk(f.then, value);
      if (f.kind === 'list') {
        if (!Array.isArray(value) || !fits(f, value.length)) return false;
        answers[f.path] = value.length;
        answers[f.path + ALL] = true;
        return value.every((one, n) => walk(item(f, n), f.flat ? { value: one } : one));
      }
      if (f.kind === 'yesno' && f.then.length) {
        // Yes is the answers inside it, so a bare true has left them out.
        if (value === true) return false;
        if (value && typeof value === 'object') {
          answers[f.path] = true;
          return walk(f.then, value);
        }
      }
      answers[f.path] = value === undefined && f.optional ? null : (value as Value);
      return value !== null && fits(f, answers[f.path]);
    });
  };
  return walk(form.fields, given) ? answers : null;
}

const day = (iso: string, short = false) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', ...(short ? {} : { day: 'numeric' as const }), year: 'numeric', timeZone: 'UTC' });

/** An answer, as a person reads it. */
export function shown(field: Field, value: Value | undefined): string {
  if (value === undefined) return '';
  if (value === null) return 'Left out';
  if (field.kind === 'list') return value === 0 ? 'None' : `${value}`;
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return value.name;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const is = field.kind === 'typed' ? field.is : field.kind === 'fact' ? FACTS[field.fact].is : 'text';
  if (typeof value === 'number') return is === 'dollars' ? `$${value.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })}` : is === 'year' ? `${value}` : value.toLocaleString('en-US');
  return is === 'date' ? day(value) : is === 'month' ? day(`${value}-01`, true) : value;
}

/** What the wallet says for a question, if it holds that fact. */
export function held(field: Field, known: Known): string | undefined {
  if (field.kind !== 'fact') return undefined;
  if (field.fact === 'ChildName' || field.fact === 'ChildBirthDate') return known.children?.[Number(field.path.match(/\.(\d+)\.[^.]+$/)?.[1] ?? -1)]?.[field.fact];
  return known[field.fact];
}

/** What America already knows, put into the questions whose types ask for it. */
export function fillIn(form: Form, known: Known): Answers {
  const answers: Answers = {};
  const walk = (fields: Field[]) => {
    for (const f of fields) {
      const value = held(f, known);
      if (value !== undefined && !f.optional && fits(f, value)) answers[f.path] = value;
      if (f.kind === 'list' && known.children?.length && inside(f.of).some((g) => g.kind === 'fact')) {
        answers[f.path] = Math.min(f.max, known.children.length);
        for (let i = 0; i < howMany(f, answers); i++) walk(item(f, i));
      } else if ('then' in f) walk(f.then);
      else if (f.kind === 'one' && f.cases) f.cases.forEach(walk);
    }
  };
  walk(form.fields);
  return answers;
}

/** The questions under the headings they belong to. One that comes after a heading's own questions stands alone. */
export function sections(entries: Entry[]): { key: string; title: string | null; item?: { list: Field; i: number }; fields: Field[] }[] {
  const out: ReturnType<typeof sections> = [];
  const open: Extract<Entry, { at: 'section' }>[] = [];
  let now: Extract<Entry, { at: 'section' }> | undefined;
  for (const entry of entries) {
    if (entry.at === 'section') {
      open.push(entry);
      out.push({ key: entry.path, title: entry.title, item: entry.item, fields: [] });
      now = entry;
      continue;
    }
    while (open.length && !entry.field.path.startsWith(`${open[open.length - 1].path}.`)) open.pop();
    const home = open[open.length - 1];
    if (home !== now || !out.length) out.push({ key: entry.field.path, title: null, fields: [] });
    now = home;
    out[out.length - 1].fields.push(entry.field);
  }
  return out;
}

/** Whether an answer is the wallet's own, which a screen says beside it. */
export function fromWallet(field: Field, answers: Answers, known: Known) {
  if (field.kind !== 'fact' || answers[field.path] === undefined) return false;
  const { fact } = field;
  if (fact === 'ChildName' || fact === 'ChildBirthDate') return !!known.children?.some((c) => c[fact] === answers[field.path]);
  return known[fact] === answers[field.path];
}
