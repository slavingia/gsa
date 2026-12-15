import type { Answer, Answers, Form, Jwk, Origins } from './schema.mjs';

export type Holder = { privateKey: CryptoKey; jwk: Jwk };
export type AgencyKeys = { open: CryptoKey; sign: CryptoKey; key: Jwk; receipt: Jwk };
export type Statement = {
  format: 'login-submission/1';
  form: string;
  version: string;
  schema: string;
  subject: string;
  answers: Record<string, Answer>;
  origins: Origins;
  declared: string;
  language: string;
  signedAt: string;
  holder: Jwk;
};
export type Signed = { statement: Statement; signature: string };
export type Envelope = { v: 1; form: string; version: string; epk: string; salt: string; iv: string; ct: string };
export type Receipt = { format: 'login-receipt/1'; form: string; version: string; digest: string; number: string; receivedAt: string; sig: string };

export const SUBMISSION: 'login-submission/1';
export function b64u(bytes: ArrayBuffer | Uint8Array): string;
export function unb64u(s: string): Uint8Array<ArrayBuffer>;
export function canonical(value: unknown): string;
export function digest(value: unknown): Promise<string>;
export function publicJwk(jwk: Jwk): Jwk;
export function published(form: Form): Form;
export function schemaDigest(form: Form): Promise<string>;
export function makeHolder(): Promise<Holder>;
export function makeAgency(): Promise<AgencyKeys>;
export function prepare(input: { form: Form; answers: Answers; origins: Origins; holder: Holder; subject: string; language?: string; now?: Date }): Promise<Signed>;
export function seal(form: Form, signed: Signed): Promise<Envelope>;
export class Refused extends Error {
  code: string;
  constructor(code: string, message: string);
}
export function receive(input: { form: Form; envelope: Envelope; agency: AgencyKeys; number: string; now?: Date; seen?: Set<string> }): Promise<{ statement: Statement; receipt: Receipt }>;
export function acknowledged(input: { form: Form; signed: Signed; receipt: Receipt }): Promise<boolean>;
export function usable(form: Form, today?: string): string[];
