// A card leaves the wallet for a screen of its own and comes back. Each side draws its own copy of the card, so each
// has to know how the other prints it at the moment it takes over: nothing may change in that frame.
import { useLocalSearchParams } from 'expo-router';
import { useSyncExternalStore } from 'react';

import { CARDS, type CardId, type Held } from '../data';
import type { Design, Details } from './faces/geometry';

/** A card as it is printed: which one, and how much of it when it can show a little or all of itself. */
export type Printing = { design: Design; details?: Details };

/** What a card that lets its holder choose prints for each amount. Its screen opens on the first. */
export function amount(design: Design, at: number, all?: boolean): Details {
  if (all) return 'full';
  if (design === 'passport') return at === 0 ? 'citizenship' : 'identity';
  if (design === 'license') return at === 0 ? 'age' : 'driving';
  return 'valid';
}

/** The cards in the wallet whose screens offer that choice. */
const CHOOSES: readonly Design[] = ['license', 'passport', 'parks', 'itin'];

/** How a card from the wallet is printed when its screen opens. The refund's screen is about who it is paid to. */
export function opens(design: Design): Printing {
  if (design === 'refund') return { design: 'payee' };
  return { design, details: CHOOSES.includes(design) ? amount(design, 0) : undefined };
}

export const same = (a: Printing, b: Printing) => a.design === b.design && (a.details ?? 'full') === (b.details ?? 'full');

let handed: Printing | null = null;
let shown: Printing | null = null;
const watchers = new Set<() => void>();
const subscribe = (watch: () => void) => {
  watchers.add(watch);
  return () => {
    watchers.delete(watch);
  };
};
const get = () => shown;

/** The wallet says how the card it is handing over is printed. No screen of its own has printed it yet. */
export function handOver(printing: Printing) {
  handed = printing;
  shown = null;
  watchers.forEach((watch) => watch());
}

/** How the wallet printed the card it handed over last. */
export const handedOver = () => handed;

/** A card's own screen says how it prints the card now, so the wallet takes the same print back. */
export function printed(printing: Printing) {
  if (shown && same(shown, printing)) return;
  shown = printing;
  watchers.forEach((watch) => watch());
}

/** How the card's own screen prints it now, or null until that screen has opened. */
export const usePrinted = () => useSyncExternalStore(subscribe, get, get);

/** The card from the wallet that this screen is the screen of, as the pile names it, or null when it came another way. */
export function useOpened(): Held | null {
  const { added, from, child } = useLocalSearchParams<{ added?: string; from?: string; child?: string }>();
  if (added || !from) return null;
  if (from === 'account') return child && /^\d+$/.test(child) ? `account:${Number(child)}` : null;
  return Object.hasOwn(CARDS, from) ? (from as CardId) : null;
}

/** A card from the wallet glided to this screen: it is in its place already, and the screen opens around it. */
export function useGlided() {
  const { added, from } = useLocalSearchParams<{ added?: string; from?: string }>();
  return !added && !!from && (Object.hasOwn(CARDS, from) || from === 'account');
}
