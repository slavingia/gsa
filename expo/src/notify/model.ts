import type { AgencyId, Body, Category } from './directory';
import type { Envelope } from './envelope';

export type Reason = 'not_expected' | 'asks_for_secrets' | 'not_useful';

export type Notice = {
  id: string;
  agency: AgencyId;
  category: Category;
  template: string;
  title: string;
  at: number;
  receipt: boolean;
  /** What an acted delivery says. It is sealed to this phone’s key and opened again when the person reads it. */
  acted?: Body;
  /** What the service handed over: only this phone’s key opens it. */
  sealed?: { envelope: Envelope; recipient: string; device: string };
  body?: Body;
  /** The site a link pointed at when it was not one of the sender’s own. */
  removed?: string;
  failed?: boolean;
  reported?: Reason;
  /** A notice this app raised itself, which opens the screen it is about. */
  opens?: 'session' | 'renewal';
};

export type Alerts = {
  names: boolean;
  agencies: Partial<Record<AgencyId, boolean>>;
  categories: Record<Category, boolean>;
  quiet: { on: boolean; start: string; end: string; zone: string };
};

export const defaultAlerts = (): Alerts => ({
  names: true,
  agencies: {},
  categories: { security: true, action_required: true, status: true, general: true },
  quiet: { on: false, start: '21:00', end: '07:00', zone: 'America/Denver' },
});

const HOUR = 3600000;

type Acted = Omit<Notice, 'at'>;

/**
 * What each sample person is told on the static site, where no service runs: what was already in the inbox, by how
 * long ago, and the one that arrives while they look. Each is a different reason an agency writes to someone.
 */
const ACTED: Record<string, { earlier: (Acted & { ago: number })[]; arriving: Acted }> = {
  // A refund to claim, a passport on its way and, from the app itself, a benefit review.
  notices: {
    earlier: [
      { id: 'acted-state-passport', agency: 'state', category: 'status', template: 'application-update', title: 'An update on your application', ago: 26 * HOUR, receipt: false, acted: { title: 'Your passport renewal was approved', text: 'Your new passport book is being printed. It will be mailed to the address on your application, and your old passport comes back separately.', action: { label: 'See your passport', url: 'https://travel.state.gov/passport' } } },
    ],
    arriving: { id: 'acted-irs-refund', agency: 'irs', category: 'status', template: 'refund-update', title: 'An update about your refund', receipt: false, acted: { title: 'Your refund is ready to claim', text: 'We have a $1,284 refund for you. Tell us which account it should go to and we’ll send it.', action: { label: 'Choose an account', url: 'https://www.irs.gov/refunds' } } },
  },
  // A name change working its way through two agencies.
  'casey-notices': {
    earlier: [
      { id: 'acted-state-name', agency: 'state', category: 'status', template: 'application-update', title: 'An update on your application', ago: 3 * 24 * HOUR, receipt: false, acted: { title: 'Your passport in your new name was approved', text: 'Your new passport book is being printed in the name Casey Morgan. Your court order comes back to you separately.', action: { label: 'See your passport', url: 'https://travel.state.gov/passport' } } },
    ],
    arriving: { id: 'acted-ssa-name', agency: 'ssa', category: 'status', template: 'record-update', title: 'An update to your record', receipt: false, acted: { title: 'Your name is updated', text: 'Our records now show the name Casey Morgan. A new card with the same number is in the mail and should reach you in about two weeks. You don’t need to do anything.' } },
  },
  // A person with a taxpayer ID and a payment plan: a date they asked to be reminded of, and a letter.
  'ana-notices': {
    earlier: [
      { id: 'acted-irs-letter', agency: 'irs', category: 'status', template: 'letter-ready', title: 'A letter is ready to read', ago: 5 * 24 * HOUR, receipt: false, acted: { title: 'We renewed your taxpayer ID', text: 'Your Individual Taxpayer Identification Number is renewed. The letter confirming it is in your online account, and a paper copy is in the mail too.' } },
    ],
    arriving: { id: 'acted-irs-payment', agency: 'irs', category: 'action_required', template: 'payment-date', title: 'A date is coming up', receipt: true, acted: { title: 'Your next payment is due June 15', text: 'Your payment plan’s next $85 payment is due on June 15. Nothing changes if it is already scheduled. A reminder is in the mail too.' } },
  },
};

export const ACTED_STARTS = Object.keys(ACTED);

/** The notice that arrives while a start is open, or nothing for a start that has no inbox of its own. */
export const arriving = (start: string): Acted | undefined => ACTED[start]?.arriving;

export function seedNotices(now: number, start = 'notices'): Notice[] {
  return (ACTED[start]?.earlier ?? []).map(({ ago, ...notice }) => ({ ...notice, at: now - ago }));
}

export function quietNow(quiet: Alerts['quiet'], at: number) {
  if (!quiet.on) return false;
  const time = new Date(at);
  const now = time.getHours() * 60 + time.getMinutes();
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const [start, end] = [minutes(quiet.start), minutes(quiet.end)];
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

/** Whether a notice may interrupt: a security alert always does, and the rest follow the person’s switches. */
export function interrupts(alerts: Alerts, notice: Pick<Notice, 'agency' | 'category'>, at: number) {
  if (notice.category === 'security') return true;
  return alerts.agencies[notice.agency] !== false && alerts.categories[notice.category] && !quietNow(alerts.quiet, at);
}

export function when(at: number, now: number) {
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return 'Now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} hr ago`;
  return minutes < 48 * 60 ? 'Yesterday' : `${Math.floor(minutes / 1440)} days ago`;
}
