import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notification } from '../components/portal/review';
import { feel, timeline } from '../feel';
import { alertsNow, dismissReturnAlert, dismissReviewAlert, RETURN_NOTICE, receiveNotice, reviewSession, seeNotice, useReview, useWallet } from '../store';
import { collect, connect, onPush, useLink } from './device';
import { agency } from './directory';
import { ARRIVING, interrupts, type Notice } from './model';

export type Listed = Notice & { read: boolean };

const opened = Date.now();

/** Everything in the inbox, newest first: what agencies sent, and the notices the app raises itself. */
export function useNotices(): Listed[] {
  const { notices, seen, sessions, returnFiled } = useWallet();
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
    if (returnFiled?.answer === null) {
      all.push({ ...RETURN_NOTICE, id: 'return-filed', template: 'return-filed', at: opened, receipt: false, opens: 'return' });
    }
    return all.sort((a, b) => b.at - a.at).map((n) => ({ ...n, read: seen.includes(n.id) }));
  }, [notices, seen, sessions, found?.renewal.status, returnFiled?.answer]);
}

export function openNotice(notice: Notice) {
  seeNotice(notice.id);
  if (notice.opens === 'session') {
    reviewSession(Number(notice.id.split('-')[1]));
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  } else if (notice.opens === 'renewal') {
    dismissReviewAlert();
    router.push('/renewal');
  } else if (notice.opens === 'return') {
    dismissReturnAlert();
    router.push('/return-filed');
  } else router.push({ pathname: '/notification', params: { id: notice.id } });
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
  const banner = shown?.wallet === wallet ? shown.notice : null;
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
