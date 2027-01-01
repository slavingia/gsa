// A form, from nothing but its types. An agency writes the TypeScript type of the record it wants to receive, and this
// reads that type into questions, works out which the wallet already answers, and checks a finished record against it
// (Sahil, 2027-01-01: “Just give us types and that’s all that’s needed to accept a form. Our agent does the rest.”,
// then “Support more complex forms to ensure it can support any form”). The type comes from outside, so it is read,
// never run: a small part of the language, and a plain reason for the rest.

import { engineFor, idOf, RULES, type Given } from './graph';
import { depends, FACT, movedRule, readRule, readTable, RuleProblem, TODAY, workOut, type Kind, type Named, type Node, type Tables, type Worth } from './rules';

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
  /** Sent by the sign-in service beside the form, from the identity it verified. America never shows it or asks anyone to type it. */
  SocialSecurityNumber: { source: 'Goes with your verified identity', is: 'identity' },
  ChildName: { source: 'From Family', is: 'text' },
  ChildBirthDate: { source: 'From Family', is: 'date' },
} as const;
export type Fact = keyof typeof FACTS;
export type Known = Partial<Record<Exclude<Fact, 'ChildName' | 'ChildBirthDate'>, string>> & { children?: { ChildName: string; ChildBirthDate: string }[] };
const OF_A_CHILD: readonly string[] = ['ChildName', 'ChildBirthDate'];

/** What stands in the record where the number would be. The number itself is never in a form, in America or in this prototype. */
export const WITH_IDENTITY = 'sent with the verified identity';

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
  Time: { is: 'time', sample: '8:30 AM' },
  /** An employer's number with the IRS. */
  EIN: { is: 'ein', sample: '00-0000000' },
  /** Someone else's Social Security number: a spouse's, a child's. Sealed like the rest and never shown in full. Here it is only ever a made-up sample, with no box to type in. */
  PersonSSN: { is: 'ssn', sample: '000-00-0000' },
  /** Where an agency should send what it pays: a routing and an account number. Guarded the same way. */
  BankAccount: { is: 'bank', sample: '000000000 000123456' },
} as const;
/** Sealed to the agency, masked on every screen, and never typed in this prototype. */
export const GUARDED: readonly string[] = ['ssn', 'bank'];
/** The states, the District of Columbia and the territories, for a field of the type State. */
export const STATES = ['Alabama', 'Alaska', 'American Samoa', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Guam', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Northern Mariana Islands', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Puerto Rico', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'U.S. Virgin Islands', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'];
/** Languages a form can carry beside English. Ones written right to left wait until the screens can turn round. */
export const LANGUAGES = { es: 'Español', zh: '中文', vi: 'Tiếng Việt', ko: '한국어', tl: 'Tagalog', ru: 'Русский', fr: 'Français', ht: 'Kreyòl ayisyen', pt: 'Português' } as const;
export type Language = keyof typeof LANGUAGES;
export type Is = (typeof TYPED)[keyof typeof TYPED]['is'];

/** A document sent with the form: its name and its SHA-256. The document itself travels beside the record. */
export type DocRef = { name: string; sha256: string };
export type Value = string | number | boolean | null | string[] | DocRef;
/** A rule as the agency wrote it, and as it was understood. */
export type Rule = { text: string; node: Node };
/** Something that has to be true before the form can go, and what to tell the person when it is not. */
export type Check = Rule & { say: string };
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
  /** A line under the question. */
  help?: string;
  /** Asked only when this is true. */
  when?: Rule;
  /** Worked out from other answers, so it is never asked. The agency works it out again. */
  compute?: Rule;
  checks?: Check[];
  /** Whose part this is, when it isn't the person's own: one of the form's signers. */
  by?: string;
  /** What the Fact Graph is told when this question applies: its own answer, or what a rule makes of the answers. */
  tells?: { path: string; rule: Rule | null }[];
} & (
  | { kind: 'fact'; fact: Fact }
  | { kind: 'typed'; is: Is; sample: string; min: number | null; max: number | null }
  | { kind: 'yesno'; options: Option[]; then: Field[]; /** Only a yes will do. */ must?: true }
  /** `cases` are the questions each choice brings with it, beside it in the record. */
  | { kind: 'one'; options: Option[]; cases: Field[][] | null }
  | { kind: 'many'; options: Option[] }
  | { kind: 'document'; record: string | null; /** A picture and nothing else. */ photo?: true }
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
  /** The Privacy Act notice and anything else that has to be shown, and the deadline in the agency's words. */
  notice: string | null;
  due: string | null;
  /** What the law or the agency asks of the signature. Only `sealed` can go from a phone. */
  finish: Finish;
  checks: Check[];
  /** Who else has to sign: what they are to the person, where their name is in the form, and when. */
  signers: { who: string; name: Rule; when: Rule | null }[];
  /** What the agency charges and who takes it. America never does. */
  fee: { amount: Rule; to: string } | null;
  tables: Tables;
  /** Whose rules `fact()` asks, by the name America knows them by. Behind the `factGraph` flag. */
  facts?: string;
  /** The form's English words, each with the same words in another language. What is missing stays in English. */
  languages: Partial<Record<Language, Record<string, string>>>;
  fields: Field[];
};
export const FINISHES = ['sealed', 'ink', 'notary', 'in-person'] as const;
export type Finish = (typeof FINISHES)[number];

export class TypeProblem extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

/** The longest type read, the most questions in one, and how far questions sit inside one another. */
export const LIMITS = { text: 120000, fields: 800, options: 300, depth: 8, list: 100, all: 20000, checks: 100, signers: 8, tables: 40 };
/** The one answer a field of the type `true` takes. */
export const AGREE: Option[] = [{ label: 'I agree', value: true }];
const YES_NO: Option[] = [{ label: 'Yes', value: true }, { label: 'No', value: false }];
/** Asked for by name, these are refused, whatever their type: nobody should learn to type them into a form like this. */
const NEVER = /^ssn|ssn$|\bssn\b|socialsecurity(number|no)?$|password|passcode|pin(code|number)?$|accountnumber|routingnumber|cardnumber/;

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
  const many: [string, string][] = [];
  const words: string[] = [];
  let tag: string | null = null;
  for (const line of lines) {
    const found = line.match(/^@(\w+)\s*(.*)$/);
    if (found) many.push([(tag = found[1]), found[2]]);
    else if (tag) many[many.length - 1][1] = `${many[many.length - 1][1]} ${line}`.trim();
    else words.push(line);
  }
  for (const [name, said] of many) tags.set(name, said);
  return { words: words.join(' '), tags, all: (name: string) => many.flatMap(([n, said]) => (n === name ? [said] : [])) };
}
type Doc = ReturnType<typeof read>;
/** What a comment may say beside its words. Any other is refused, so that a slip in one is not silently dropped. */
const OF_FORM = ['form', 'omb', 'sign', 'without', 'notice', 'due', 'finish', 'rule', 'signer', 'fee', 'table', 'facts', ...Object.keys(LANGUAGES)];
const OF_FIELD = ['sample', 'min', 'max', 'each', 'record', 'help', 'when', 'compute', 'rule', 'by', 'fact'];
function known(said: Doc, tags: string[], line: number) {
  for (const t of said.tags.keys()) if (!tags.includes(t)) throw new TypeProblem(`America doesn’t know @${t} here.`, line);
}

/** `filedBefore` as a person would say it: “Filed before”. */
export function plain(name: string) {
  const words = name.replace(/_+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return (words.charAt(0).toUpperCase() + words.slice(1)).replace(/social security/i, 'Social Security').replace(/\b(ein|ssn|vin)\b/i, (w) => w.toUpperCase());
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
    if (++count > LIMITS.fields) throw new TypeProblem('This type has too many questions for one form.', name.line);
    known(said, OF_FIELD, name.line);
    const path = under ? `${under}.${name.text}` : name.text;
    const optional = take('?');
    need(':');
    const shape = union(path, depth);
    const made = make(path, name.text, shape, said, optional);
    refused(made, name.text, name.line);
    return made;
  }

  function make(path: string, name: string, shape: Shape, said: Doc, optional: boolean): Field {
    const short = plain(name);
    const base = { path, short, ask: said.words || `${short}?`, worded: !!said.words, optional };
    const made: Field = { ...base, ...kindOf(shape, name, path, base, said) };
    const help = said.tags.get('help');
    const when = said.tags.get('when');
    const compute = said.tags.get('compute');
    if (help) made.help = help;
    if (when) made.when = { text: when, node: UNREAD };
    if (compute) made.compute = { text: compute, node: UNREAD };
    const checks = said.all('rule').map((text) => checked(text, shape.line));
    if (checks.length) made.checks = checks;
    if (said.tags.has('by')) made.by = said.tags.get('by');
    const tells = said.all('fact').map((text) => {
      // `/filingStatus`, or `/filingStatus: status === 'Single' ? 'single' : 'headOfHousehold'`
      const [, to, rule] = text.match(/^((?:\/[A-Za-z]\w*)(?:\/#\/[A-Za-z]\w*)?)(?::\s*(.+))?$/) ?? [];
      if (!to) throw new TypeProblem('@fact is where the Fact Graph keeps it, and a rule if it isn’t the answer itself: “/agi: wages + interest”.', shape.line);
      return { path: to, rule: rule ? { text: rule, node: UNREAD } : null };
    });
    if (tells.length) made.tells = tells;
    return made;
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
      const of = flat ? [make(`${path}.value`, 'value', list, { words: each, tags: new Map(), all: () => [] }, false)] : list.objects[0];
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
        if (w === 'Photo') return { kind: 'document' as const, record: null, photo: true as const };
        if (w === 'true') return { kind: 'yesno' as const, options: AGREE, then: [], must: true as const };
        if (w === 'State') return { kind: 'one' as const, options: STATES.map((t) => ({ label: t, value: t })), cases: null };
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
    const words = own!.worded ? own! : base.worded ? { ...own!, ask: base.ask, worded: true } : own!;
    return { path: key, ask: words.ask, short: words.short, worded: words.worded, optional: false, kind: 'one', options, cases };
  }

  /** Inside a list, a fact about the person filling the form in would be wrong: each item is someone or something else. */
  function outsiders(fields: Field[], line: number): Field[] {
    for (const f of inside(fields)) if (f.kind === 'fact' && !OF_A_CHILD.includes(f.fact)) throw new TypeProblem(`${f.fact} is the person filling this in. In a list, ${f.fact === 'SocialSecurityNumber' ? 'leave it out' : `use ${FACTS[f.fact].is === 'date' ? 'Date' : f.fact === 'MailingAddress' ? 'Address' : 'PersonName'}`}.`, line);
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
      if (found.some((f) => f.name === name.text) || Object.hasOwn(FACTS, name.text) || Object.hasOwn(TYPED, name.text) || ['Document', 'Photo', 'State', 'boolean', 'true', 'false'].includes(name.text)) throw new TypeProblem(`There is already a type called ${name.text}.`, name.line);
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
  known(main.said, OF_FORM, main.line);
  for (const part of parts) {
    known(part.said, [], part.line);
    named.set(part.name, part.body);
  }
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
  const finish = tag('finish') ?? 'sealed';
  if (!(FINISHES as readonly string[]).includes(finish)) throw new TypeProblem(`@finish is one of ${FINISHES.join(', ')}.`, main.line);
  const rules = tag('facts');
  if (rules && !Object.hasOwn(RULES, rules)) throw new TypeProblem(`America doesn’t have the rules “${rules}”.`, main.line);
  // The engine is only loaded with the `factGraph` flag on.
  if (rules && !engineFor(rules)) throw new TypeProblem('This form asks the IRS’s Fact Graph, which is turned off here.', main.line);
  return settle({
    ...(rules ? { facts: rules } : {}),
    name: main.said.words || plain(main.name), number: tag('form'), omb: tag('omb'), sign: tag('sign'), without: tag('without'), notice: tag('notice'), due: tag('due'), finish: finish as Finish,
    checks: main.said.all('rule').map((text) => checked(text, main.line)),
    tables: Object.fromEntries(main.said.all('table').map((text) => tabled(text, main.line))),
    fee: tag('fee') === null ? null : charged(tag('fee')!, main.line),
    languages: Object.fromEntries((Object.keys(LANGUAGES) as Language[]).flatMap((l) => {
      const all = main.said.all(l).map((text) => {
        const [, english, theirs] = text.match(/^(.+?) = (.+)$/) ?? [];
        if (!english) throw new TypeProblem(`@${l} is the English, “ = ”, and the same words in ${LANGUAGES[l]}.`, main.line);
        return [english.trim(), theirs.trim()];
      });
      return all.length ? [[l, Object.fromEntries(all)]] : [];
    })),
    signers: main.said.all('signer').map((text) => {
      // `Spouse: spouse.name when jointReturn`
      const [, who, name, when] = text.match(/^([^:]+):\s*([\w.]+)(?:\s+when\s+(.+))?$/) ?? [];
      if (!who) throw new TypeProblem('@signer is who, then where their name is: “Spouse: spouse.name when joint”.', main.line);
      return { who: who.trim(), name: { text: name, node: UNREAD }, when: when ? { text: when, node: UNREAD } : null };
    }),
    fields,
  }, main.line);
}

/** A rule that has been written down and not yet understood. `settle` reads them all once the whole form is known. */
export const UNREAD: Node = { is: 'value', value: false };

/** `amountPaid <= amountDue: You can’t pay more than you owe.` The first colon outside quotes and “? :” ends the rule. */
function checked(text: string, line: number): Check {
  let asked = 0;
  for (const m of text.matchAll(/'(?:[^'\\]|\\.)*'|[?:]/g)) {
    if (m[0] === '?') asked++;
    else if (m[0] === ':' && !asked--) {
      const say = text.slice(m.index + 1).trim();
      if (say) return { text: text.slice(0, m.index).trim(), node: UNREAD, say };
      break;
    }
  }
  throw new TypeProblem('@rule is what has to be true, a colon, and what to tell the person when it isn’t.', line);
}

const tabled = (text: string, line: number) => {
  try {
    return readTable(text);
  } catch (e) {
    throw new TypeProblem((e as Error).message, line);
  }
};
/** `book === 'Both' ? 160 : 130: U.S. Department of State` */
function charged(text: string, line: number) {
  const found = text.match(/^(.+):\s*([^:?']+)$/);
  if (!found) throw new TypeProblem('@fee is the amount, a colon, and who takes it.', line);
  return { amount: { text: found[1].trim(), node: UNREAD }, to: found[2].trim() };
}

/** Some things nobody should learn to type into a form, whatever the form calls its type. */
export function refused(field: Field, name: string, line: number) {
  if ((field.kind === 'fact' && field.fact === 'SocialSecurityNumber') || (field.kind === 'typed' && GUARDED.includes(field.is))) return;
  if ([name.toLowerCase().replace(/_/g, ''), plain(name).toLowerCase()].some((n) => NEVER.test(n))) throw new TypeProblem(`America doesn’t ask people to type “${plain(name).toLowerCase()}”. Leave it out and say so with @without.`, line);
}

const KINDS: Record<Is | 'identity', Kind> = { text: 'text', long: 'text', email: 'text', phone: 'text', date: 'date', month: 'date', year: 'number', dollars: 'number', number: 'number', time: 'text', ein: 'text', ssn: 'other', bank: 'other', identity: 'other' };
function kindFor(f: Field): Kind {
  switch (f.kind) {
    case 'fact': return KINDS[FACTS[f.fact].is];
    case 'typed': return KINDS[f.is];
    case 'yesno': return 'yesno';
    case 'one': return 'text';
    case 'many': return 'many';
    default: return 'other';
  }
}

/** Reads every rule in a form against the form itself, and refuses one that names nothing, goes in a circle or can't be asked. */
export function settle(form: Form, line: number): Form {
  const found = new Map<string, { field: Field; lists: string[] }[]>();
  const look = (fields: Field[], lists: string[]): number => fields.reduce((n, f) => {
    found.set(f.path, [...(found.get(f.path) ?? []), { field: f, lists }]);
    if (f.kind === 'list') return n + 1 + f.max * look(f.of, [...lists, f.path]);
    return n + 1 + ('then' in f ? look(f.then, lists) : f.kind === 'one' && f.cases ? f.cases.reduce((m, c) => m + look(c, lists), 0) : 0);
  }, 0);
  if (look(form.fields, []) > LIMITS.all) throw new TypeProblem('This form could grow too long. Put a @max on its lists.', line);

  /** A name means the nearest one: beside the rule first, then in what holds it, out to the whole form. */
  const names = (under: string, mine: string[]) => (word: string): Named | null => {
    if (word === FACT) return form.facts ? { path: `${FACT}:${form.facts}:`, kind: 'number', list: null, options: null } : null;
    for (let at = under; ; at = at.slice(0, Math.max(0, at.lastIndexOf('.')))) {
      const path = at ? `${at}.${word}` : word;
      const here = found.get(path);
      if (here) {
        const [{ field, lists }] = here;
        const beyond = lists.slice(mine.filter((l) => lists.includes(l)).length);
        if (beyond.length > 1) throw new RuleProblem(`“${word}” is in a list inside a list.`);
        const options = here.every((h) => h.field.kind === 'one') ? here.flatMap((h) => (h.field.kind === 'one' ? h.field.options.map((o) => o.value as string) : [])) : null;
        if (here.some((h) => kindFor(h.field) !== kindFor(field))) throw new RuleProblem(`“${word}” means different things in different answers.`);
        return { path, kind: kindFor(field), list: beyond[0] ?? null, options };
      }
      if (!at) return null;
    }
  };
  const problem = (e: unknown, where: string): never => {
    if (e instanceof RuleProblem) throw new TypeProblem(`${where}: ${e.message}`, line);
    throw e;
  };
  const understand = (rule: Rule, kind: Kind, under: string, lists: string[], where: string): Node => {
    try {
      const read = readRule(rule.text, names(under, lists), form.tables);
      if (read.kind !== kind) throw new RuleProblem(kind === 'yesno' ? 'This has to be true or false.' : 'This gives the wrong kind of answer.');
      return read.node;
    } catch (e) {
      return problem(e, where);
    }
  };
  const needs = new Map<string, Set<string>>();
  const waits = (path: string, on: string[]) => needs.set(path, new Set([...(needs.get(path) ?? []), ...on]));
  if (Object.keys(form.tables).length > LIMITS.tables) throw new TypeProblem('This form has too many tables.', line);
  const walk = (fields: Field[], under: string, lists: string[], up: string | null, by?: string): Field[] => fields.map((f): Field => {
    const scope = f.path.slice(0, Math.max(0, f.path.lastIndexOf('.')));
    const where = `“${f.path}”`;
    const next: Field = { ...f };
    if (f.by) {
      const signer = form.signers.find((s) => s.who === f.by);
      if (!signer) throw new TypeProblem(`${where}: @by has to be one of the form’s @signers.`, line);
      if (by && by !== f.by) throw new TypeProblem(`${where} is inside someone else’s part.`, line);
      if (lists.length) throw new TypeProblem(`${where}: someone else’s part can’t be inside a list.`, line);
      // Their part is there when they are.
      if (signer.when && !f.when && !by) f = { ...f, when: { ...signer.when } };
      next.when = f.when;
    }
    const whose = f.by ?? by;
    if (whose) next.by = whose;
    if (whose && f.kind === 'fact') throw new TypeProblem(`${where}: ${f.fact} is the person filling this in, and this part is the ${whose.toLowerCase()}’s.`, line);
    if (up) waits(f.path, [up]);
    if (f.when) {
      next.when = { ...f.when, node: understand(f.when, 'yesno', scope, lists, where) };
      waits(f.path, depends(next.when.node));
    }
    if (f.compute) {
      if ((f.kind !== 'typed' && f.kind !== 'yesno') || (f.kind === 'yesno' && f.then.length)) throw new TypeProblem(`${where}: only a number, a date, words or a yes or no can be worked out.`, line);
      next.compute = { ...f.compute, node: understand(f.compute, kindFor(f), scope, lists, where) };
      waits(f.path, depends(next.compute.node));
    }
    if (f.tells) {
      if (!form.facts) throw new TypeProblem(`${where}: @fact needs @facts on the form, to say whose rules.`, line);
      if (lists.length > 1 || (f.kind === 'list' && lists.length)) throw new TypeProblem(`${where}: the Fact Graph can’t be told about a list inside a list.`, line);
      next.tells = f.tells.map((t) => {
        if (t.path.includes('#') !== (lists.length > 0)) throw new TypeProblem(`${where}: ${lists.length ? 'inside a list, @fact is about one item: “/jobs/#/income”' : 'only something in a list can be told about one item'}.`, line);
        if (!t.rule) {
          if (!['typed', 'yesno', 'list', 'fact'].includes(f.kind)) throw new TypeProblem(`${where}: say what to tell the Fact Graph: “${t.path}: …”.`, line);
          waits(FACT, [f.path]);
          return t;
        }
        let node: Node;
        try {
          node = readRule(t.rule.text, names(scope, lists), form.tables).node;
        } catch (e) {
          return problem(e, where);
        }
        waits(FACT, [f.path, ...depends(node)]);
        return { ...t, rule: { ...t.rule, node } };
      });
    }
    if (f.checks) next.checks = f.checks.map((c) => ({ ...c, node: understand(c, 'yesno', f.kind === 'group' ? f.path : scope, lists, where) }));
    if ('then' in next) next.then = walk(next.then, f.path, lists, f.path, whose);
    else if ('of' in next) next.of = walk(next.of, f.path, [...lists, f.path], null, whose);
    else if (next.kind === 'one' && next.cases) next.cases = next.cases.map((c) => walk(c, f.path, lists, f.path, whose));
    return next;
  });
  if (form.checks.length > LIMITS.checks) throw new TypeProblem('This form has too many rules.', line);
  if (form.signers.length > LIMITS.signers) throw new TypeProblem('This form needs too many people to sign.', line);
  const fields = walk(form.fields, '', [], null);
  const done = new Set<string>();
  const circle = (path: string, on: string[]) => {
    if (on.includes(path)) throw new TypeProblem(path === FACT ? 'What the Fact Graph is told depends on a figure from it.' : `“${path}” depends on itself.`, line);
    if (done.has(path)) return;
    needs.get(path)?.forEach((n) => circle(n, [...on, path]));
    done.add(path);
  };
  needs.forEach((_, path) => circle(path, []));
  /** A name in a list means everyone on it signs: each shareholder, each adult in the home. */
  const whoSigns = ({ who, name }: Form['signers'][number]): Node => {
    const at = names('', [])(name.text);
    if (!at?.list) return understand(name, 'text', '', [], '@signer');
    if (at.kind !== 'text') throw new TypeProblem('@signer: This gives the wrong kind of answer.', line);
    if ([...found.values()].some((all) => all.some(({ field }) => field.by === who))) throw new TypeProblem(`Everyone on a list signs as “${who}”, so none of them can have a part to fill in.`, line);
    return { is: 'each', of: 'every', list: at.list, path: at.path };
  };
  const english = new Set(wordsOf(form));
  for (const [l, all] of Object.entries(form.languages)) for (const words of Object.keys(all)) if (!english.has(words)) throw new TypeProblem(`@${l}: this form doesn’t say “${words.slice(0, 80)}”.`, line);
  return {
    ...form, fields,
    fee: form.fee && { ...form.fee, amount: { ...form.fee.amount, node: understand(form.fee.amount, 'number', '', [], '@fee') } },
    checks: form.checks.map((c) => ({ ...c, node: understand(c, 'yesno', '', [], '@rule') })),
    signers: form.signers.map((s) => ({ ...s, name: { ...s.name, node: whoSigns(s) }, when: s.when && { ...s.when, node: understand(s.when, 'yesno', '', [], '@signer') } })),
  };
}

/** Every word of a form a person reads, which is what can be put into another language. */
export const wordsOf = (form: Form): string[] => [form.name, form.sign, form.notice, form.due, form.without, form.fee?.to, ...form.checks.map((c) => c.say), ...form.signers.map((s) => s.who),
  ...inside(form.fields).flatMap((f) => [f.ask, f.short, f.help, ...(f.checks ?? []).map((c) => c.say), ...('options' in f ? f.options.map((o) => o.label) : []), ...(f.kind === 'list' ? [f.each] : [])])].filter((w): w is string => !!w);

/** A few of the form's own words in another language, or as they are when it has none for them. */
export const sayIn = (form: Form, language: Language | null, words: string) => { const all = language && form.languages[language]; return all && Object.hasOwn(all, words) ? all[words] : words; };

/** The same form in another language. Only its words change: the record's keys and values stay as the agency wrote them. */
export function inLanguage(form: Form, language: Language | null): Form {
  if (!language || !form.languages[language]) return form;
  const say = <T extends string | null | undefined>(w: T) => (w ? sayIn(form, language, w) : w) as T;
  const checks = <T extends Check[] | undefined>(all: T) => all?.map((c) => ({ ...c, say: say(c.say) })) as T;
  const go = (fields: Field[]): Field[] => fields.map((f) => {
    const short = say(f.short);
    // A question made from a name is made again from the name's own words.
    const next = { ...f, short, ask: f.worded || say(f.ask) !== f.ask || short === f.short ? say(f.ask) : `${language === 'es' ? '¿' : ''}${short}?` };
    if (f.help) next.help = say(f.help);
    if (f.checks) next.checks = checks(f.checks);
    if ('options' in next) next.options = next.options.map((o) => ({ ...o, label: say(o.label) }));
    if ('then' in next) next.then = go(next.then);
    if (next.kind === 'list') { next.each = say(next.each); next.of = go(next.of); }
    if (next.kind === 'one' && next.cases) next.cases = next.cases.map(go);
    return next;
  });
  return { ...form, name: say(form.name), sign: say(form.sign), notice: say(form.notice), due: say(form.due), without: say(form.without), fee: form.fee && { ...form.fee, to: say(form.fee.to) }, checks: checks(form.checks), fields: go(form.fields) };
}

/** What the agency charges for these answers, or null when it charges nothing or that isn't known yet. */
export function feeOf(form: Form, answers: Answers, today = localDay()): number | null {
  const amount = form.fee && workOut(form.fee.amount.node, facing(form.fields, answers, today).of);
  return typeof amount === 'number' && amount > 0 ? cents(amount) : null;
}

/** Whether a question is there, and what each name is worth, with the answers so far. */
function facing(fields: Field[], answers: Answers, today: string) {
  type Spot = { field: Field; up: Spot | null; when: unknown };
  const spots = new Map<string, Spot[]>();
  const place = (list: Field[], up: Spot | null, when: unknown) => {
    for (const field of list) {
      const spot = { field, up, when };
      spots.set(field.path, [...(spots.get(field.path) ?? []), spot]);
      if (field.kind === 'group') place(field.then, spot, undefined);
      else if (field.kind === 'yesno') place(field.then, spot, true);
      else if (field.kind === 'one') field.cases?.forEach((c, i) => place(c, spot, field.options[i].value));
      else if (field.kind === 'list') for (let i = 0; i < Math.min(howMany(field, answers), field.max); i++) place(item(field, i), spot, undefined);
    }
  };
  place(fields, null, undefined);
  const worths = new Map<string, Worth>();
  const there = ({ field, up, when }: Spot): boolean | undefined => {
    const above = up ? there(up) : true;
    if (above !== true) return above;
    if (up && when !== undefined) {
      const said = worth(up.field);
      if (said !== when) return said === undefined ? undefined : false;
    }
    return field.when ? (workOut(field.when.node, of) as boolean | undefined) : true;
  };
  /** A field's own value, whether or not it applies. */
  function worth(f: Field): Worth {
    if (f.compute) {
      const out = workOut(f.compute.node, of);
      return f.kind === 'typed' && f.is === 'dollars' && typeof out === 'number' ? cents(out) : out;
    }
    const given = answers[f.path];
    if (f.kind === 'group') return true;
    if (f.kind === 'list') return howMany(f, answers);
    if (!fits(f, given)) return undefined;
    return given && typeof given === 'object' && !Array.isArray(given) ? given.name : given;
  }
  /** Everything the Fact Graph is told, or null while an answer it needs is missing. */
  function told(): { given: Given; by: Map<string, string> } | null {
    const given: Given = { lists: {}, facts: {} };
    const by = new Map<string, string>();
    for (const spot of [...spots.values()].flat()) {
      const { field } = spot;
      if (!field.tells) continue;
      const here = there(spot);
      if (here === undefined) return null;
      if (!here) continue;
      for (const { path, rule } of field.tells) {
        const value = rule ? workOut(rule.node, of) : worth(field);
        if (value === undefined) return null;
        if (field.kind === 'list' && !rule) given.lists[path] = Array.from({ length: value as number }, (_, i) => idOf(i));
        else if (value !== null) given.facts[path] = `${value}`;
        by.set(path, field.path);
      }
    }
    return { given, by };
  }
  let all: ReturnType<typeof told> | undefined;
  /** What the rules make of the answers, or the question whose answer they don't take. */
  function asked(name: string): { read: (path: string) => Worth } | { refused: string | null } | null {
    all ??= told();
    const engine = engineFor(name);
    if (!all || !engine) return null;
    const out = engine.work(all.given);
    return 'read' in out ? out : { refused: all.by.get(out.refused) ?? null };
  }
  function of(path: string): Worth {
    if (path === TODAY) return today;
    if (path.startsWith(`${FACT}:`)) {
      const [, name, figure] = path.split(':');
      const out = asked(name);
      return out && 'read' in out ? out.read(figure) : undefined;
    }
    if (worths.has(path)) return worths.get(path);
    let out: Worth = null;
    for (const spot of spots.get(path) ?? []) {
      const here = there(spot);
      if (here) { out = worth(spot.field); break; }
      if (here === undefined) out = undefined;
    }
    worths.set(path, out);
    return out;
  }
  return { shows: (f: Field) => !f.when || workOut(f.when.node, of) === true, of, worth, asked };
}
/** To the cent, half a cent up and away from zero. */
const cents = (n: number) => Math.sign(n) * Math.floor(Math.abs(n) * 100 + 0.5 + 1e-7) / 100 + 0;
export const localDay = (at?: number) => { const d = at === undefined ? new Date() : new Date(at); return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`; };

/** The same answers with every sum worked out and put in its place, as a screen shows them. */
export function workedOut(form: Form, answers: Answers, today = localDay()): Answers {
  const now = facing(form.fields, answers, today);
  const next = { ...answers };
  for (const f of applying(form.fields, answers, today)) if (f.compute) {
    const value = now.worth(f);
    if (value === undefined) delete next[f.path];
    else next[f.path] = value as Value;
  }
  return next;
}

/** What is wrong with the answers together, in the agency's words, and by which question. */
export function problems(form: Form, answers: Answers, today = localDay()): { path: string | null; say: string }[] {
  const now = facing(form.fields, answers, today);
  const fail = (path: string | null, checks: Check[] = []) => checks.flatMap((c) => (workOut(c.node, now.of) === false ? [{ path, say: c.say }] : []));
  const walk = (fields: Field[]): ReturnType<typeof problems> => fields.filter(now.shows).flatMap((f) => [...fail(f.path, f.checks), ...inner(f, answers).flatMap(walk)]);
  return [...walk(form.fields), ...fail(null, form.checks), ...(form.facts ? unanswered(form, answers, now, form.facts) : [])];
}
/** What the Fact Graph won't take, or has no figure for. A form never goes on with a blank where a figure belongs. */
function unanswered(form: Form, answers: Answers, now: ReturnType<typeof facing>, name: string): { path: string | null; say: string }[] {
  const rules = now.asked(name);
  if (!rules) return [];
  if ('refused' in rules) {
    const plainly = rules.refused?.replace(/\.\d+(?=\.)/g, '');
    return [{ path: rules.refused, say: `The IRS’s rules don’t take this answer: ${every(form.fields).find((f) => f.path === plainly)?.short ?? 'one of them'}.` }];
  }
  const blank = applying(form.fields, answers).find((f) => f.compute && now.of(f.path) === undefined && depends(f.compute.node).every((on) => on === FACT));
  return blank ? [{ path: blank.path, say: 'The IRS’s rules have no figure for these answers.' }] : [];
}
/** What a question opens, with the answer it has: nothing, one set, or one for each item. */
function inner(f: Field, answers: Answers): Field[][] {
  if (f.kind === 'group') return [f.then];
  if (f.kind === 'yesno') return answers[f.path] === true ? [f.then] : [];
  if (f.kind === 'one' && f.cases) return [f.cases[f.options.findIndex((o) => o.value === answers[f.path])] ?? []];
  return f.kind === 'list' ? Array.from({ length: Math.min(howMany(f, answers), f.max) }, (_, i) => item(f, i)) : [];
}

/** Everyone else who has to sign, given the answers. */
export function signers(form: Form, answers: Answers, today = localDay()): { who: string; name: string }[] {
  const now = facing(form.fields, answers, today);
  return form.signers.flatMap(({ who, name: { node }, when }) => {
    if (when && workOut(when.node, now.of) !== true) return [];
    if (node.is !== 'each') return [{ who, name: `${workOut(node, now.of) ?? ''}` }];
    const many = now.of(node.list);
    return Array.from({ length: typeof many === 'number' ? many : 0 }, (_, i) => ({ who, name: `${now.of(`${node.list}.${i}${node.path.slice(node.list.length)}`) ?? ''}` }));
  });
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
  const rule = <R extends Rule>(r: R): R => ({ ...r, node: movedRule(r.node, from, to) });
  if (next.when) next.when = rule(next.when);
  if (next.compute) next.compute = rule(next.compute);
  if (next.checks) next.checks = next.checks.map(rule);
  // Told about this item, by the id it has in the list.
  if (next.tells) next.tells = next.tells.map((t) => ({ path: t.path.replace('/#/', `/#${idOf(Number(to.slice(to.lastIndexOf('.') + 1)))}/`), rule: t.rule && rule(t.rule) }));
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
export type Entry = { at: 'section'; path: string; title: string; by?: string; item?: { list: Field; i: number } } | { at: 'field'; field: Field };
export function outline(fields: Field[], answers: Answers, today = localDay()): Entry[] {
  const now = facing(fields, answers, today);
  const walk = (all: Field[]): Entry[] => all.filter(now.shows).flatMap((f): Entry[] => {
    const inside = inner(f, answers).map(walk);
    if (f.kind === 'group') return f.quiet ? inside.flat() : [{ at: 'section', path: f.path, by: f.by, title: f.worded ? f.ask : f.short }, ...inside.flat()];
    if (f.kind === 'list') return [...inside.flatMap((one, i): Entry[] => [{ at: 'section', path: `${f.path}.${i}`, title: `${f.each} ${i + 1}`, by: f.by, item: { list: f, i } }, ...one]), { at: 'field', field: f }];
    return [{ at: 'field', field: f }, ...inside.flat()];
  });
  return walk(fields);
}

/** One person's part of an outline: theirs, or with no `by` everything that is nobody else's. */
export const partOf = (entries: Entry[], by?: string) => entries.filter((e) => (e.at === 'field' ? e.field.by : e.by) === by);

/** The questions that apply, in order, given the answers so far. One inside a “yes” is there only after the yes. */
export const applying = (fields: Field[], answers: Answers, today?: string): Field[] => outline(fields, answers, today).flatMap((e) => (e.at === 'field' ? [e.field] : []));

const real = (iso: string) => {
  const day = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso) && iso >= '1850' && iso < '2200';
};
function typedFits(is: Is | 'identity', value: unknown, min: number | null, max: number | null): boolean {
  if (is === 'dollars' || is === 'number' || is === 'year') {
    if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e12) return false;
    if (is === 'dollars' && Math.abs(value * 100 - Math.round(value * 100)) > 1e-4) return false;
    if (is === 'year' && (!Number.isInteger(value) || value < 1850 || value >= 2200)) return false;
    return value >= (min ?? (is === 'dollars' ? 0 : -1e12)) && value <= (max ?? 1e12);
  }
  if (is === 'identity') return value === WITH_IDENTITY;
  if (typeof value !== 'string' || value !== value.trim() || !value) return false;
  switch (is) {
    case 'text': return value.length <= (max ?? 200) && value.length >= (min ?? 1) && !/[\n\r]/.test(value);
    case 'long': return value.length <= (max ?? 4000) && value.length >= (min ?? 1);
    case 'email': return value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    case 'phone': return /^[+\d][\d ().-]{5,24}$/.test(value) && (value.match(/\d/g)?.length ?? 0) >= 7;
    case 'date': return /^\d{4}-\d\d-\d\d$/.test(value) && real(value);
    case 'month': return /^\d{4}-\d\d$/.test(value) && real(`${value}-01`);
    case 'time': return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    case 'ein': return /^\d\d-\d{7}$/.test(value);
    case 'ssn': return /^\d{3}-\d\d-\d{4}$/.test(value);
    case 'bank': return /^\d{9} \d{4,17}$/.test(value);
  }
}

/** A made-up answer to put in. “17 days ago” keeps a date near the day the form is tried. */
export const sampleFor = (field: Field, today = localDay()) => {
  const sample = field.kind === 'typed' ? field.sample : '';
  const [, n] = sample.match(/^(\d+) days ago$/) ?? [];
  return n ? asTyped({ ...field, kind: 'typed', is: 'date', sample, min: null, max: null }, new Date(Date.parse(`${today}T12:00:00Z`) - Number(n) * 864e5).toISOString().slice(0, 10)) : sample;
};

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
  } else if (is === 'time') {
    const [, h, m, half] = words.match(/^(\d{1,2}):(\d\d)\s*([ap])\.?m\.?$/i) ?? [];
    value = h && Number(h) >= 1 && Number(h) <= 12 ? `${`${(Number(h) % 12) + (/p/i.test(half) ? 12 : 0)}`.padStart(2, '0')}:${m}` : words;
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
  if (is === 'time') return clock(`${value}`);
  if (is === 'date') return `${value}`.replace(/^(\d+)-(\d+)-(\d+)$/, '$2/$3/$1');
  return is === 'month' ? `${value}`.replace(/^(\d+)-(\d+)$/, '$2/$1') : `${value}`;
}

export function fits(field: Field, value: Value | undefined): boolean {
  if (value === undefined) return false;
  if (value === null) return field.optional;
  switch (field.kind) {
    case 'fact': return typedFits(FACTS[field.fact].is, value, null, null);
    case 'typed': return typedFits(field.is, value, field.min ?? (field.compute ? -1e12 : null), field.max);
    case 'many': return Array.isArray(value) && value.length > 0 && new Set(value).size === value.length && value.every((v) => field.options.some((o) => o.value === v));
    case 'yesno': return field.must ? value === true : typeof value === 'boolean';
    case 'one': return field.options.some((o) => o.value === value);
    case 'document': return typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 2 && typeof value.name === 'string' && !!value.name && value.name.length <= 200 && /^[0-9a-f]{64}$/.test(value.sha256);
    case 'list': return typeof value === 'number' && Number.isInteger(value) && value >= field.min && value <= field.max;
    case 'group': return false;
  }
}

/** What a person still has to answer. A list waits until they say that is all of them. */
/** Only one person's: their own part, or with no `by` everything that is nobody else's. */
export const left = (form: Form, answers: Answers, by?: string) => applying(form.fields, answers).filter((f) => f.by === by && !f.compute && (!fits(f, answers[f.path]) || (f.kind === 'list' && !thatsAll(f, answers))));

export type Plain = { [key: string]: string | number | boolean | DocRef | Plain | (string | number | Plain)[] };
const nameOf = (f: Field) => f.path.slice(f.path.lastIndexOf('.') + 1);

/** The record the agency asked for: exactly its type, and nothing it did not ask about. */
export function record(form: Form, answers: Answers, today = localDay()): Plain {
  const now = facing(form.fields, answers, today);
  const build = (fields: Field[]): Plain => Object.fromEntries(fields.filter(now.shows).flatMap((f): [string, Plain[string]][] => {
    const key = nameOf(f);
    if (f.kind === 'group') return [[key, build(f.then)]];
    const value = f.compute ? (now.worth(f) as Value | undefined) : answers[f.path];
    if (f.compute && value === null) return [];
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
export function readRecord(form: Form, given: unknown, today = localDay()): Answers | null {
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
      // A sum is worked out again below and never taken from the record. So is whether a question applied.
      if (f.compute || (value === undefined && f.when)) return true;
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
  if (!walk(form.fields, given)) return null;
  // The record these answers make, sums and all, has to be the very one that came, and break none of the rules.
  try {
    if (!same(record(form, answers, today), given) || problems(form, answers, today).length) return null;
  } catch {
    return null;
  }
  return workedOut(form, answers, today);
}
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

const day = (iso: string, locale: string, short = false) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { month: 'long', ...(short ? {} : { day: 'numeric' as const }), year: 'numeric', timeZone: 'UTC' });

const clock = (t: string) => `${Number(t.slice(0, 2)) % 12 || 12}${t.slice(2)} ${t < '12' ? 'AM' : 'PM'}`;
/** An answer, as a person reads it. */
export function shown(field: Field, value: Value | undefined, locale = 'en-US'): string {
  if (value === undefined) return '';
  if (value === null) return 'Left out';
  if (field.kind === 'list') return value === 0 ? 'None' : `${value}`;
  const label = (v: string | boolean) => ('options' in field && field.options.find((o) => o.value === v)?.label) || (typeof v === 'string' ? v : v ? 'Yes' : 'No');
  if (Array.isArray(value)) return value.map(label).join(', ');
  if (typeof value === 'object') return value.name;
  if (typeof value === 'boolean' || 'options' in field) return label(value as string | boolean);
  const is = field.kind === 'typed' ? field.is : field.kind === 'fact' ? FACTS[field.fact].is : 'text';
  if (is === 'identity') return 'Goes with your verified identity';
  if (is === 'ssn') return `•••-••-${`${value}`.slice(-4)}`;
  if (is === 'bank') return `Account ending ${`${value}`.slice(-4)}`;
  if (is === 'time') return clock(`${value}`);
  if (typeof value === 'number') return is === 'dollars' ? `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })}` : is === 'year' ? `${value}` : value.toLocaleString('en-US', { maximumFractionDigits: 6 });
  return is === 'date' ? day(value, locale) : is === 'month' ? day(`${value}-01`, locale, true) : value;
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
      if (value !== undefined && !f.compute && !f.optional && fits(f, value)) answers[f.path] = value;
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
