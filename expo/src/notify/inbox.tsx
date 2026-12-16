import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notification } from '../components/portal/review';
import { feel, timeline } from '../feel';
import { alertsNow, dismissReviewAlert, receiveNotice, reviewSession, useReview, useWallet } from '../store';
import { collect, connect, onPush, useLink } from './device';
import { agency, type AgencyId } from './directory';
import { ARRIVING, interrupts, type Notice, type Reply } from './model';

export type Listed = Notice & { read: boolean };

const opened = Date.now();

/** Everything in the inbox, newest first: what agencies sent, and the two notices the app raises itself. */
export function useNotices(): Listed[] {
  const { notices, seen, sessions } = useWallet();
  const found = useReview();
  return useMemo(() => {
    const all: Notice[] = [...notices];
    const [session] = sessions;
    if (session && !session.ended && session.confirmation === 'pending') {
      all.push({ id: `session-${session.id}`, agency: 'login', category: 'security', template: 'sign-in', title: 'Signed in to IRS just now. Was this you?', at: session.started, receipt: false, opens: 'session' });
    }
    if (found?.renewal.status === 'due') {
      all.push({ id: 'renewal', agency: 'utah-dws', category: 'action_required', template: 'review-due', title: 'A review is due soon', at: opened - 3 * 3600000, receipt: true, opens: 'renewal' });
    }
    return all.sort((a, b) => b.at - a.at).map((n) => ({ ...n, read: seen.includes(n.id) }));
  }, [notices, seen, sessions, found?.renewal.status]);
}

export type Conversation = { agency: AgencyId; name: string; notices: Listed[]; replies: Reply[]; last: number; line: string; unread: number };

export function useConversations(): Conversation[] {
  const notices = useNotices();
  const { replies } = useWallet();
  return useMemo(() => {
    const found = new Map<AgencyId, Conversation>();
    for (const n of [...notices].reverse()) {
      const c = found.get(n.agency) ?? { agency: n.agency, name: agency(n.agency)?.name ?? 'Login.gov', notices: [], replies: [], last: 0, line: '', unread: 0 };
      c.notices.push(n);
      c.last = n.at;
      c.line = n.body?.title ?? n.title;
      if (!n.read) c.unread += 1;
      found.set(n.agency, c);
    }
    for (const r of replies) {
      const c = found.get(r.agency);
      if (!c) continue;
      c.replies.push(r);
      if (r.at >= c.last) {
        c.last = r.at;
        c.line = `You: ${r.text}`;
      }
    }
    return [...found.values()].sort((a, b) => b.last - a.last);
  }, [notices, replies]);
}

export const useUnread = () => useNotices().filter((n) => !n.read).length;

export function openNotice(notice: Pick<Notice, 'agency'>) {
  router.push({ pathname: '/conversation', params: { with: notice.agency } });
}

export function actOn(notice: Notice) {
  if (notice.opens === 'session') {
    reviewSession(Number(notice.id.split('-')[1]));
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  } else if (notice.opens === 'renewal') {
    dismissReviewAlert();
    router.push('/renewal');
  }
}

export function lockLine(notice: Pick<Notice, 'agency' | 'title'>, names: boolean) {
  return names ? `${agency(notice.agency)?.name ?? 'Login.gov'}: ${notice.title}` : 'You have a new message.';
}

/** The banner for a notice that arrives while the wallet is open, and the loop that fetches from a service. */
export function Arrivals() {
  const { surface, handoff, proof, scenario, opening, personaId } = useWallet();
  const link = useLink();
  const insets = useSafeAreaInsets();
  const [shown, setBanner] = useState<{ notice: Notice; wallet: string } | null>(null);
  const wallet = `${personaId}-${opening}`;
  const path = usePathname();
  const { with: talking } = useGlobalSearchParams<{ with?: string }>();
  const reading = path === '/conversation' ? talking : null;
  const banner = shown?.wallet === wallet && shown.notice.agency !== reading ? shown.notice : null;
  const live = surface === 'wallet' && !!proof && !handoff;

  const arrive = useCallback((fresh: Notice[]) => {
    const loud = fresh.find((n) => interrupts(alertsNow(), n, Date.now()));
    if (!loud) return;
    setBanner({ notice: loud, wallet });
    feel('tick', 'light');
  }, [wallet]);

  useEffect(() => {
    if (!live || link.base || scenario !== 'notices') return;
    return timeline([[1600, () => {
      if (alertsNow().agencies[ARRIVING.agency] === false) return;
      const notice = { ...ARRIVING, at: Date.now() };
      if (receiveNotice(notice)) arrive([notice]);
    }]]);
  }, [live, link.base, scenario, opening, arrive]);

  useEffect(() => {
    if (live && link.base) connect(personaId);
  }, [live, link.base, personaId]);

  useEffect(() => {
    if (!live || link.status !== 'on') return;
    let busy = false;
    const look = async () => {
      if (busy) return;
      busy = true;
      arrive(await collect());
      busy = false;
    };
    look();
    const timer = setInterval(look, 2500);
    const stop = onPush(look);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [live, link.status, arrive]);

  const dismiss = useCallback(() => setBanner(null), []);
  if (!live || !banner) return null;
  return (
    <Notification
      key={banner.id}
      top={Math.max(insets.top, 10) + 34}
      message={lockLine(banner, alertsNow().names)}
      onPress={() => {
        setBanner(null);
        openNotice(banner);
      }}
      dismiss={dismiss}
    />
  );
}
