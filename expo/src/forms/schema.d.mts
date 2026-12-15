export type Text = string | Record<string, string>;
export type Answer = string | number | boolean | string[];
export type Answers = Record<string, Answer | undefined>;
export type Origins = Record<string, string>;
export type AttributeId = 'name' | 'birth_date' | 'address.home' | 'ssn.record' | 'identity.document' | 'license.number' | 'veteran.status';
export type Control = 'radio' | 'checkboxes' | 'yesno' | 'stepper' | 'date' | 'text' | 'proved';
export type Response = 'voluntary' | 'benefit' | 'mandatory';

export type Property = {
  type: string;
  enum?: string[];
  const?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  items?: { type?: string; enum?: string[] };
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
};

export type Rule = { effect: 'SHOW' | 'HIDE'; condition: { scope: string; schema: Record<string, unknown> } };

export type Element = {
  scope: string;
  control: Control;
  label: Text;
  hint?: Text;
  options?: Record<string, Text>;
  earliest?: number;
  latest?: number;
  fill?: { attribute: AttributeId; issuer?: string };
  why?: Text;
  rule?: Rule;
};

export type Page = { title: Text; help: Text; elements: Element[]; rule?: Rule };

export type Jwk = { kty: string; crv: string; x: string; y: string; d?: string };

export type Form = {
  format: 'login-form/1';
  id: string;
  version: string;
  languages: string[];
  agency: { id: string; name: string; domain: string };
  title: Text;
  summary: Text;
  notice: { omb: string; expires: string; minutes: number; response: Response; authority?: Text; purpose: Text; use: Text; comments: Text; privacy?: Text };
  otherWays: Text[];
  data: { type: 'object'; properties: Record<string, Property>; required?: string[] };
  pages: Page[];
  sign: { statement: Text };
  submit: { url: string; key?: Jwk; receipt?: Jwk };
};

export const FORMAT: 'login-form/1';
export const ATTRIBUTES: Record<AttributeId, { title: string; type: string }>;
export const CONTROLS: Record<Control, string[]>;
export const RESPONSES: Record<Response, string>;
export function realDate(s: unknown): boolean;
export function shiftDate(iso: string, days: number): string;
export function matches(schema: unknown, value: unknown): boolean;
export function keyOf(scope: unknown): string | null;
export function say(text: Text | undefined, language?: string): string;
export function shown(rule: Rule | undefined, answers: Answers): boolean;
export function visiblePages(form: Form, answers: Answers): { page: Page; index: number; elements: Element[] }[];
export function visibleKeys(form: Form, answers: Answers): string[];
export function problems(form: Form, answers: Answers, origins?: Origins): Record<string, 'missing' | 'invalid' | 'unproved' | 'unasked'>;
export function trimmed(form: Form, answers: Answers): Record<string, Answer>;
export function check(form: unknown, options?: { today?: string }): string[];
