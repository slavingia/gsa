import type { Href } from 'expo-router';

import type { Emblem } from '../components/marks';

export type Category = 'security' | 'action_required' | 'status' | 'general';
export type AgencyId = 'login' | 'irs' | 'utah-dws' | 'state';
export type Template = { category: Category; receipt?: boolean; /** The set answers a person can send back, sealed to the agency. */ replies?: string[]; /** The agency may ask for documents and a signature, sent back sealed with one answer. */ documents?: boolean; title: { en: string; es: string } };
export type Agency = { id: AgencyId; name: string; domains: string[]; templates: Record<string, Template> };

export const AGENCIES: Agency[] = [
  {
    id: 'login',
    name: 'Login with America',
    domains: ['america.gov'],
    templates: {
      'sign-in': { category: 'security', title: { en: 'A new sign-in to your account. Was this you?', es: 'Un nuevo inicio de sesión en su cuenta. ¿Fue usted?' } },
    },
  },
  {
    id: 'irs',
    name: 'IRS',
    domains: ['irs.gov'],
    templates: {
      'return-filed': { category: 'security', title: { en: 'A return was filed in your name. Was this you?', es: 'Se presentó una declaración a su nombre. ¿Fue usted?' } },
      'refund-update': { category: 'status', title: { en: 'An update about your refund', es: 'Una novedad sobre su reembolso' } },
      'letter-ready': { category: 'status', replies: ['Please mail me a paper copy', 'Please call me about it'], title: { en: 'A letter is ready to read', es: 'Hay una carta lista para leer' } },
      'payment-date': { category: 'action_required', receipt: true, title: { en: 'A date is coming up', es: 'Se acerca una fecha' } },
      'documents-needed': { category: 'action_required', receipt: true, documents: true, replies: ['I will send it this week', 'Please mail me the form'], title: { en: 'The IRS needs something from you', es: 'El IRS necesita algo de usted' } },
      'documents-received': { category: 'status', title: { en: 'An update on what you sent', es: 'Una novedad sobre lo que envió' } },
    },
  },
  {
    id: 'utah-dws',
    name: 'Utah DWS',
    domains: ['jobs.utah.gov', 'medicaid.utah.gov'],
    templates: {
      'review-due': { category: 'action_required', receipt: true, replies: ['I will finish it this week', 'Please mail me the form', 'Please call me about it'], title: { en: 'A review is due soon', es: 'Pronto vence una revisión' } },
      'decision-ready': { category: 'status', title: { en: 'A decision is ready to read', es: 'Hay una decisión lista para leer' } },
    },
  },
  {
    id: 'state',
    name: 'State Department',
    domains: ['state.gov'],
    templates: {
      'application-update': { category: 'status', title: { en: 'An update on your application', es: 'Una novedad sobre su solicitud' } },
      'travel-reminder': { category: 'general', title: { en: 'A reminder before you travel', es: 'Un recordatorio antes de viajar' } },
    },
  },
];

export const MARKS: Record<AgencyId, Emblem> = { login: 'america', irs: 'irs', 'utah-dws': 'dws', state: 'state' };

export const KINDS: { id: Category; title: string; about: string }[] = [
  { id: 'security', title: 'Security alerts', about: 'Sign-ins and changes to your account' },
  { id: 'action_required', title: 'Action required', about: 'Something is due or needs an answer' },
  { id: 'status', title: 'Status updates', about: 'Where something you started stands' },
  { id: 'general', title: 'General', about: 'Reminders and news from an agency' },
];

export const kind = (id: Category) => KINDS.find((k) => k.id === id) ?? KINDS[3];
export const agency = (id: string) => AGENCIES.find((a) => a.id === id);

/** Pages on an agency’s own site that this app can open as a screen of its own. */
export const SCREENS: Record<string, Href> = {
  'https://jobs.utah.gov/mycase/review': '/renewal',
  'https://travel.state.gov/passport': '/passport',
};

/** A document an agency asks for. `from` lists the records in the wallet that can answer it, so nothing need be found. */
export type Wanted = { id: string; label: string; hint?: string; from?: string[] };
/** What an agency asks for in a notice: documents, and a statement the person signs once over all of them. */
export type Ask = { documents: Wanted[]; statement: string };
export type Body = { title: string; text: string; action?: { label: string; url: string }; ask?: Ask };

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

export function readBody(value: unknown): Body {
  const v = value as Partial<Body> | null;
  if (!v || typeof v.title !== 'string' || typeof v.text !== 'string') throw new Error('The message is not in a form this app reads');
  const action = v.action && typeof v.action.label === 'string' && typeof v.action.url === 'string' ? { label: v.action.label.slice(0, 40), url: v.action.url } : undefined;
  const a = v.ask as Partial<Ask> | undefined;
  const documents = Array.isArray(a?.documents) ? a.documents.slice(0, 5).filter((d) => d && /^[a-z0-9-]{1,32}$/.test(d.id) && typeof d.label === 'string').map((d) => ({ id: d.id, label: clip(d.label, 80), hint: clip(d.hint, 160) || undefined, from: Array.isArray(d.from) ? d.from.filter((f): f is string => typeof f === 'string').slice(0, 4) : undefined })) : [];
  const ask = documents.length && typeof a?.statement === 'string' && a.statement.trim() ? { documents, statement: a.statement.slice(0, 600) } : undefined;
  return { title: v.title.slice(0, 120), text: v.text.slice(0, 1200), action, ask };
}

export const QUIET = [
  { label: '9 PM to 7 AM', start: '21:00', end: '07:00' },
  { label: '10 PM to 8 AM', start: '22:00', end: '08:00' },
];
