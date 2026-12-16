import type { Href } from 'expo-router';

import type { Emblem } from '../components/marks';

export type Category = 'security' | 'action_required' | 'status' | 'general';
/** The four the app knows, and any integration the service's directory lists. */
export type AgencyId = string;
export type Template = { category: Category; receipt?: boolean; title: { en: string; es: string } };
export type Agency = { id: AgencyId; name: string; domains: string[]; templates: Record<string, Template> };

export const AGENCIES: Agency[] = [
  {
    id: 'login',
    name: 'Login.gov',
    domains: ['login.gov'],
    templates: {
      'sign-in': { category: 'security', title: { en: 'A new sign-in to your account. Was this you?', es: 'Un nuevo inicio de sesión en su cuenta. ¿Fue usted?' } },
    },
  },
  {
    id: 'irs',
    name: 'IRS',
    domains: ['irs.gov'],
    templates: {
      'refund-update': { category: 'status', title: { en: 'An update about your refund', es: 'Una novedad sobre su reembolso' } },
      'letter-ready': { category: 'status', title: { en: 'A letter is ready to read', es: 'Hay una carta lista para leer' } },
      'payment-date': { category: 'action_required', receipt: true, title: { en: 'A date is coming up', es: 'Se acerca una fecha' } },
    },
  },
  {
    id: 'utah-dws',
    name: 'Utah DWS',
    domains: ['jobs.utah.gov', 'medicaid.utah.gov'],
    templates: {
      'review-due': { category: 'action_required', receipt: true, title: { en: 'A review is due soon', es: 'Pronto vence una revisión' } },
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
  {
    id: 'ssa',
    name: 'Social Security',
    domains: ['ssa.gov'],
    templates: {
      'record-update': { category: 'status', title: { en: 'An update to your record', es: 'Una novedad en su registro' } },
      'statement-ready': { category: 'general', title: { en: 'Your yearly statement is ready', es: 'Su informe anual está listo' } },
    },
  },
  {
    id: 'va',
    name: 'VA',
    domains: ['va.gov'],
    templates: {
      'message-ready': { category: 'status', title: { en: 'A secure message is ready to read', es: 'Hay un mensaje seguro listo para leer' } },
      'appointment-soon': { category: 'action_required', receipt: true, title: { en: 'An appointment is coming up', es: 'Se acerca una cita' } },
    },
  },
];

export const MARKS: Record<AgencyId, Emblem | undefined> = { login: 'login', irs: 'irs', 'utah-dws': 'dws', state: 'state', ssa: 'ssa', va: 'va' };

export const KINDS: { id: Category; title: string; about: string }[] = [
  { id: 'security', title: 'Security alerts', about: 'Sign-ins and changes to your account' },
  { id: 'action_required', title: 'Action required', about: 'Something is due or needs an answer' },
  { id: 'status', title: 'Status updates', about: 'Where something you started stands' },
  { id: 'general', title: 'General', about: 'Reminders and news from an agency' },
];

export const kind = (id: Category) => KINDS.find((k) => k.id === id) ?? KINDS[3];
/** Integrations this build has no copy of, as the service's directory lists them. Any Login.gov integration can be one. */
const learned = new Map<string, Agency>();

export function learn(agencies: Agency[]) {
  learned.clear();
  for (const a of agencies) if (!AGENCIES.some((mine) => mine.id === a.id)) learned.set(a.id, { id: a.id, name: String(a.name).slice(0, 40), domains: a.domains, templates: a.templates });
}

export const agency = (id: string) => AGENCIES.find((a) => a.id === id) ?? learned.get(id);

/** Everyone who can send to this person, for the switches. */
export const senders = () => [...AGENCIES, ...learned.values()].filter((a) => a.id !== 'login');

/** Pages on an agency’s own site that this app can open as a screen of its own. */
export const SCREENS: Record<string, Href> = {
  'https://www.irs.gov/refunds': '/refund',
  'https://jobs.utah.gov/mycase/review': '/renewal',
  'https://travel.state.gov/passport': '/passport',
};

export type Body = { title: string; text: string; action?: { label: string; url: string } };

export function readBody(value: unknown): Body {
  const v = value as Partial<Body> | null;
  if (!v || typeof v.title !== 'string' || typeof v.text !== 'string') throw new Error('The message is not in a form this app reads');
  const action = v.action && typeof v.action.label === 'string' && typeof v.action.url === 'string' ? { label: v.action.label.slice(0, 40), url: v.action.url } : undefined;
  return { title: v.title.slice(0, 120), text: v.text.slice(0, 1200), action };
}

export const QUIET = [
  { label: '9 PM to 7 AM', start: '21:00', end: '07:00' },
  { label: '10 PM to 8 AM', start: '22:00', end: '08:00' },
];
