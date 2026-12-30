import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notification } from '../components/banner';
import { feel, timeline } from '../feel';
import { alertsNow, announce, dismissReturnAlert, dismissReviewAlert, noticesNow, RETURN_NOTICE, receiveNotice, seeNotice, useReview, useWallet } from '../store';
import { collect, connect, onPush, useLink } from './device';
import { agency, kind, MARKS } from './directory';
import { ARRIVING, interrupts, type Notice } from './model';
import { THREAD_AGENCY, type Thread } from './threads';
import type { Emblem } from '../components/marks';

export type Listed = Notice & { read: boolean };

const opened = Date.now();

/** Everything in the inbox, newest first: what agencies sent, and the notices the app raises itself. */
export function useNotices(): Listed[] {
  const { notices, seen, returnFiled } = useWallet();
  const found = useReview();
  return useMemo(() => {
    const all: Notice[] = [...notices];
    if (found?.renewal.status === 'due') {
      all.push({ id: 'renewal', agency: 'utah-dws', category: 'action_required', template: 'review-due', title: 'A review is due soon', at: opened - 3 * 3600000, receipt: true, opens: 'renewal' });
    }
    if (returnFiled?.answer === null) {
      all.push({ ...RETURN_NOTICE, id: 'return-filed', template: 'return-filed', at: opened, receipt: false, opens: 'return' });
    }
    return all.sort((a, b) => b.at - a.at).map((n) => ({ ...n, read: seen.includes(n.id) }));
  }, [notices, seen, found?.renewal.status, returnFiled?.answer]);
}

export type Message = { id: string; mark: Emblem; from: string; title: string; about: string; at: number; read: boolean; open: () => void };

export const openThread = (id: string) => router.push({ pathname: '/thread', params: { id } });

/** The inbox as the person sees it: notices and conversations in one list, newest first. */
export function useMessages(): Message[] {
  const notices = useNotices();
  const { threads } = useWallet();
  return useMemo(() => [
    ...notices.map((n) => ({ id: n.id, mark: MARKS[n.agency], from: agency(n.agency)?.name ?? 'America', title: n.title, about: kind(n.category).title, at: n.at, read: n.read, open: () => openNotice(n) })),
    ...threads.map((t) => ({ id: t.id, mark: t.agency, from: THREAD_AGENCY[t.agency], title: t.title, about: 'Conversation', at: t.at, read: t.read, open: () => openThread(t.id) })),
  ].sort((a, b) => b.at - a.at), [notices, threads]);
}

/** How many messages nobody has opened. */
export const useUnread = () => useMessages().filter((m) => !m.read).length;

export function openNotice(notice: Notice) {
  seeNotice(notice.id);
  if (notice.opens === 'renewal') {
    dismissReviewAlert();
    router.push('/renewal');
  } else if (notice.opens === 'return') {
    dismissReturnAlert();
    router.push('/return-filed');
  } else router.push({ pathname: '/notification', params: { id: notice.id } });
}

export function lockLine(notice: Pick<Notice, 'agency' | 'title'>, names: boolean) {
  return names ? `${agency(notice.agency)?.name ?? 'America'}: ${notice.title}` : 'You have a new message.';
}

/** The banner for a notice that arrives while the wallet is open, and the loop that fetches from a service. */
export function Arrivals() {
  const { surface, proof, scenario, opening, personaId, threads, announcing } = useWallet();
  const link = useLink();
  const insets = useSafeAreaInsets();
  const [shown, setBanner] = useState<{ notice: Notice; wallet: string } | null>(null);
  const wallet = `${personaId}-${opening}`;
  const banner = shown?.wallet === wallet ? shown.notice : null;
  const live = surface === 'wallet' && !!proof;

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
    // A tap on the lock screen names a notice that may not be fetched yet: fetch, then open it.
    const stop = onPush(look, async (id) => {
      for (let i = 0; i < 8; i++) {
        const notice = noticesNow().find((n) => n.id === id);
        if (notice) return openNotice(notice);
        if (!busy) {
          busy = true;
          arrive(await collect());
          busy = false;
        } else await new Promise((r) => setTimeout(r, 500));
      }
    });
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [live, link.status, arrive]);

  // A conversation an agency has just started, such as its answer to a form. The banner waits for the receipt to close.
  const [thread, setThread] = useState<Thread | null>(null);
  const waiting = live ? threads.find((t) => t.id === announcing) : undefined;
  useEffect(() => {
    if (!waiting) return;
    return timeline([[1400, () => {
      setThread(waiting);
      announce(null);
      feel('tick', 'light');
    }]]);
  }, [waiting]);
  const put = useCallback(() => setThread(null), []);

  const dismiss = useCallback(() => setBanner(null), []);
  if (live && thread && !threads.find((t) => t.id === thread.id)?.read) {
    return (
      <Notification
        key={thread.id}
        top={Math.max(insets.top, 10) + 34}
        message={alertsNow().names ? `${THREAD_AGENCY[thread.agency]}: ${thread.title}` : 'You have a new message.'}
        onPress={() => {
          put();
          openThread(thread.id);
        }}
        dismiss={put}
      />
    );
  }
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
