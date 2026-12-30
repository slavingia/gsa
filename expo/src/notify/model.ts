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
  /** Who to answer once it is open: the agency's identifier for the person and this phone. Nothing it said. */
  answerAs?: { recipient: string; device: string };
  body?: Body;
  /** The site a link pointed at when it was not one of the sender’s own. */
  removed?: string;
  failed?: boolean;
  reported?: Reason;
  /** A notice this app raised itself, which opens the screen it is about. */
  opens?: 'session' | 'renewal' | 'return';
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

export const ARRIVING: Omit<Notice, 'at'> = {
  id: 'acted-irs-refund',
  agency: 'irs',
  category: 'status',
  template: 'refund-update',
  title: 'An update about your refund',
  receipt: false,
  acted: { title: 'Your refund is approved', text: 'We approved your $1,284 refund. We send it to the bank account on your return.', action: { label: 'Check your refund', url: 'https://www.irs.gov/refunds' } },
};

export function seedNotices(now: number): Notice[] {
  return [
    {
      id: 'acted-state-passport',
      agency: 'state',
      category: 'status',
      template: 'application-update',
      title: 'An update on your application',
      at: now - 26 * HOUR,
      receipt: false,
      acted: { title: 'Your passport renewal was approved', text: 'Your new passport book is being printed. It will be mailed to the address on your application, and your old passport comes back separately.', action: { label: 'See your passport', url: 'https://travel.state.gov/passport' } },
    },
  ];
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
