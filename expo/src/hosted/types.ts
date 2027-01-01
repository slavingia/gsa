// A form, from nothing but its types. An agency writes the TypeScript type of the record it wants to receive, and this
// reads that type into questions, works out which the wallet already answers, and checks a finished record against it
// (Sahil, 2027-01-01: “Just give us types and that’s all that’s needed to accept a form. Our agent does the rest.”).
// The type comes from outside, so it is read, never run: a small part of the language, and a plain reason for the rest.

/** Facts a verified person already has in America. A type that names one is filled in, not asked. */
export const FACTS = {
  FullName: 'From your verified ID',
  BirthDate: 'From your verified ID',
  MailingAddress: 'You confirmed it by mail',
} as const;
export type Fact = keyof typeof FACTS;

/** Kinds of answer a person would type. The prototype offers a few samples of each instead of a box to type in. */
const SAMPLED = {
  Dollars: [0, 180, 420],
  number: [0, 1, 2, 3, 4],
} as const;

export type Value = string | number | boolean | null | string[];
export type Option = { label: string; value: string | number | boolean };
export type Field = {
  /** Where the answer goes in the record: `worked.pay` is `pay`, asked when `worked` is yes. */
  path: string;
  /** The question, in the agency's words, or made from the field's name when it gave none. */
  ask: string;
  /** The same thing as a label on the review and at the agency's desk. */
  short: string;
  worded: boolean;
  optional: boolean;
} & (
  | { kind: 'fact'; fact: Fact }
  | { kind: 'yesno'; options: Option[]; then: Field[] }
  | { kind: 'one'; options: Option[]; sampled: boolean; dollars: boolean }
  | { kind: 'many'; options: Option[] }
  | { kind: 'group'; then: Field[] }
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
const LIMITS = { text: 8000, fields: 60, options: 12, depth: 4 };
const YES_NO: Option[] = [{ label: 'Yes', value: true }, { label: 'No', value: false }];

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
  const tags: Record<string, string> = {};
  const words: string[] = [];
  let tag: string | null = null;
  for (const line of lines) {
    const found = line.match(/^@(\w+)\s*(.*)$/);
    if (found) tags[(tag = found[1])] = found[2];
    else if (tag) tags[tag] = `${tags[tag]} ${line}`.trim();
    else words.push(line);
  }
  return { words: words.join(' '), tags: new Map(Object.entries(tags)) };
}

/** `filedBefore` as a person would say it: “Filed before”. */
export function plain(name: string) {
  const words = name.replace(/_+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type Shape = { texts: string[]; words: string[]; objects: Field[][]; list: boolean; line: number };

export function readType(source: string): Form {
  if (source.length > LIMITS.text) throw new TypeProblem('This type is too long to read.', 1);
  const all = tokens(source);
  const end: Token = { kind: 'mark', text: '', line: all[all.length - 1]?.line ?? 1 };
  let at = 0;
  let count = 0;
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
    let shape: Shape;
    if (take('(')) {
      shape = union(path, depth);
      need(')');
    } else if (is('{')) shape = { texts: [], words: [], objects: [members(path, depth + 1)], list: false, line };
    else if (peek().kind === 'text') shape = { texts: [all[at++].text], words: [], objects: [], list: false, line };
    else shape = { texts: [], words: [word().text], objects: [], list: false, line };
    if (take('[')) {
      need(']');
      if (shape.list) throw new TypeProblem('A list of lists isn’t something a person can answer.', line);
      shape = { ...shape, list: true };
    }
    return shape;
  }

  function union(path: string, depth: number): Shape {
    take('|');
    const parts = [one(path, depth)];
    while (take('|')) parts.push(one(path, depth));
    if (parts.length === 1) return parts[0];
    if (parts.some((p) => p.list)) throw new TypeProblem('Put the choices in brackets: (\'A\' | \'B\')[].', parts[0].line);
    return { texts: parts.flatMap((p) => p.texts), words: parts.flatMap((p) => p.words), objects: parts.flatMap((p) => p.objects), list: false, line: parts[0].line };
  }

  function field(under: string, depth: number): Field {
    const said = doc();
    const name = word();
    if (!/^[a-zA-Z]\w*$/.test(name.text) || name.text in {}) throw new TypeProblem(`“${name.text}” can’t be a field’s name.`, name.line);
    if (++count > LIMITS.fields) throw new TypeProblem('This type has too many questions for one form.', name.line);
    const path = under ? `${under}.${name.text}` : name.text;
    const optional = take('?');
    need(':');
    const shape = union(path, depth);
    const short = plain(name.text);
    const base = { path, short, ask: said.words || `${short}?`, worded: !!said.words, optional };
    return { ...base, ...kindOf(shape, name.text) };
  }

  function kindOf({ texts, words, objects, list, line }: Shape, name: string) {
    if (new Set(texts).size !== texts.length) throw new TypeProblem('The same choice is there twice.', line);
    if (texts.length > LIMITS.options) throw new TypeProblem('That’s too many choices for one question.', line);
    const options = texts.map((t) => ({ label: t, value: t }));
    if (texts.length && !words.length && !objects.length) return list ? { kind: 'many' as const, options } : { kind: 'one' as const, options, sampled: false, dollars: false };
    if (list) throw new TypeProblem('A list has to be of choices, like (\'A\' | \'B\')[].', line);
    if (!texts.length && !objects.length) {
      if (words.length === 1 && words[0] === 'boolean' || (words.length === 2 && words.includes('true') && words.includes('false'))) return { kind: 'yesno' as const, options: YES_NO, then: [] };
      if (words.length === 1) {
        if (Object.hasOwn(FACTS, words[0])) return { kind: 'fact' as const, fact: words[0] as Fact };
        if (Object.hasOwn(SAMPLED, words[0])) {
          const dollars = words[0] === 'Dollars';
          return { kind: 'one' as const, sampled: true, dollars, options: SAMPLED[words[0] as keyof typeof SAMPLED].map((n) => ({ label: dollars ? `$${n}` : `${n}`, value: n })) };
        }
        if (words[0] === 'string') throw new TypeProblem(`“${name}” is open text, which this prototype doesn’t ask for. Give it choices.`, line);
        throw new TypeProblem(`America doesn’t know the type ${words[0]}.`, line);
      }
    }
    if (!texts.length && objects.length === 1) {
      if (!words.length) return { kind: 'group' as const, then: objects[0] };
      if (words.length === 1 && words[0] === 'false') return { kind: 'yesno' as const, options: YES_NO, then: objects[0] };
    }
    throw new TypeProblem(`America can’t turn the type of “${name}” into a question.`, line);
  }

  function members(under: string, depth: number): Field[] {
    if (depth > LIMITS.depth) throw new TypeProblem('These questions sit too deep inside one another.', peek().line);
    need('{');
    const fields: Field[] = [];
    while (!is('}')) {
      if (!peek().text && at >= all.length) throw new TypeProblem('The type stops before its closing “}”.', end.line);
      const { line } = peek();
      const next = field(under, depth);
      if (fields.some((f) => f.path === next.path)) throw new TypeProblem(`“${next.path}” is there twice.`, line);
      fields.push(next);
      if (!take(';') && !take(',') && !is('}') && peek().kind !== 'doc' && peek().kind !== 'word') throw new TypeProblem('Expected “;” here.', peek().line);
      if (is('}')) break;
      // A comment after the last field belongs to nothing.
      if (peek().kind === 'doc' && all[at + 1]?.text === '}') at++;
    }
    need('}');
    return fields;
  }

  const said = doc();
  take('export');
  const { line } = peek();
  const interfaced = take('interface');
  if (!interfaced) need('type');
  const name = word().text;
  if (!interfaced) need('=');
  const fields = members('', 1);
  take(';');
  if (at < all.length) throw new TypeProblem('One form is one type, and there is more after it.', peek().line);
  if (!fields.length) throw new TypeProblem('This type has nothing to ask.', line);
  const tag = (key: string) => said.tags.get(key) || null;
  return { name: said.words || plain(name), number: tag('form'), omb: tag('omb'), sign: tag('sign'), without: tag('without'), fields };
}

/** The type with every comment taken out: what is left when an agency gives the types and nothing else. */
export const bare = (source: string) => source.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n?/gm, '');

export type Answers = Record<string, Value>;

/** The questions that apply, in order, given the answers so far. One inside a “yes” is there only after the yes. */
export function applying(fields: Field[], answers: Answers): Field[] {
  return fields.flatMap((f) => {
    if (f.kind === 'group') return applying(f.then, answers);
    return f.kind === 'yesno' && answers[f.path] === true ? [f, ...applying(f.then, answers)] : [f];
  });
}

export function fits(field: Field, value: Value | undefined): boolean {
  if (value === undefined) return false;
  if (value === null) return field.optional;
  switch (field.kind) {
    case 'fact': return typeof value === 'string' && !!value && value.length <= 200 && (field.fact !== 'BirthDate' || /^\d{4}-\d\d-\d\d$/.test(value));
    case 'many': return Array.isArray(value) && value.length > 0 && new Set(value).size === value.length && value.every((v) => field.options.some((o) => o.value === v));
    case 'yesno': return typeof value === 'boolean';
    case 'one': return field.sampled ? typeof value === 'number' && Number.isFinite(value) && value >= 0 : field.options.some((o) => o.value === value);
    case 'group': return false;
  }
}

/** What a person still has to answer. */
export const left = (form: Form, answers: Answers) => applying(form.fields, answers).filter((f) => !fits(f, answers[f.path]));

export type Plain = { [key: string]: string | number | boolean | string[] | Plain };

/** The record the agency asked for: exactly its type, and nothing it did not ask about. */
export function record(form: Form, answers: Answers): Plain {
  const build = (fields: Field[]): Plain => Object.fromEntries(fields.flatMap((f) => {
    const key = f.path.slice(f.path.lastIndexOf('.') + 1);
    if (f.kind === 'group') return [[key, build(f.then)]];
    const value = answers[f.path];
    if (!fits(f, value)) throw new Error(`${f.path} has no answer`);
    if (value === null) return [];
    return [[key, f.kind === 'yesno' && value === true && f.then.length ? build(f.then) : value]];
  }));
  return build(form.fields);
}

/** Reads a record back into answers, or null when it is not exactly of this type. The agency's side runs this. */
export function readRecord(form: Form, given: unknown): Answers | null {
  const answers: Answers = {};
  const walk = (fields: Field[], from: unknown): boolean => {
    if (!from || typeof from !== 'object' || Array.isArray(from)) return false;
    const has = from as Record<string, unknown>;
    const names = fields.map((f) => f.path.slice(f.path.lastIndexOf('.') + 1));
    if (Object.keys(has).some((k) => !names.includes(k))) return false;
    return fields.every((f, i) => {
      const value = Object.hasOwn(has, names[i]) ? has[names[i]] : undefined;
      if (f.kind === 'group') return walk(f.then, value);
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

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** An answer, as a person reads it. */
export function shown(field: Field, value: Value | undefined): string {
  if (value === undefined) return '';
  if (value === null) return 'Left out';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return field.kind === 'one' && field.dollars ? `$${value}` : `${value}`;
  return field.kind === 'fact' && field.fact === 'BirthDate' ? day(value) : value;
}

/** What America already knows, put into the questions whose types ask for it. */
export function fillIn(form: Form, known: Record<Fact, string>): Answers {
  const every = (fields: Field[]): Field[] => fields.flatMap((f) => ('then' in f ? [f, ...every(f.then)] : [f]));
  return Object.fromEntries(every(form.fields).flatMap((f) => (f.kind === 'fact' && !f.optional && known[f.fact] ? [[f.path, known[f.fact]]] : [])));
}
