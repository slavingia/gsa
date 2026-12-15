// A tiny in-memory store so the prototype remembers what you do while it is open.
// Nothing is saved or sent anywhere.
import { useSyncExternalStore } from 'react';

import { CARDS, childCount, PERSONAS, PHONE_WALLETS, type Ask, type CardDef, type CardId, type Child, type Copyable, type LogEntry, type PersonaId, type PhoneWallet } from './data';

export type Delegate = {
  id: string;
  name: string;
  relation: string;
  agency: string;
  can: string[];
  until: string;
};

export type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

/** What a code is showing: the claim, what goes with it, and what the person checking it reads. */
export type Showing = {
  /** The claim, as it reads before "confirmed". */
  what: string;
  /** A short list of what goes along with it. */
  shown: string;
  /** The whole card is shown, so the code does not say "only". */
  all?: boolean;
  /** Who stands behind it, as it reads after "Verified by". */
  by: string;
  /** The checker gets a photo to match against the person in front of them. */
  photo: boolean;
  /** Each line the checker reads. */
  facts: [label: string, value: string][];
  /** What stays in the wallet. */
  kept?: string;
};

const SAMPLE_SHOWING: Showing = { what: 'Veteran status', shown: 'Status, photo', by: 'VA', photo: true, facts: [['Veteran status', 'Yes']], kept: 'name, service record' };

type State = {
  personaId: PersonaId;
  /** The tucked cards, back to front. It starts as the person's own order and changes when a card is moved. */
  order: CardId[];
  /** The children on the Family card. */
  children: Child[];
  /** The sample child has been added. There is only one to add. */
  childAdded: boolean;
  /** That child has not been seen on the Family card yet, so the card can point them out. */
  childNew: boolean;
  /** The parks pass has been found and added. */
  passAdded: boolean;
  /** A card that has been added and not yet seen in the pocket, so it can catch the light when it is. */
  fresh: CardId | null;
  /** What the code on screen is showing. */
  showing: Showing | null;
  /** Where the person lives now, and an address that is waiting for its letter to be confirmed. */
  address: { current: string; pending: string | null };
  delegates: Delegate[];
  log: LogEntry[];
  /** Jordan: Mia's Trump Account has been claimed. */
  claimed: boolean;
  /** Casey: the airline's request for a Known Traveler Number has been answered. */
  ktnShared: boolean;
  /** Jordan: the car rental app's request has been answered. */
  rentalShared: boolean;
  /** Casey: the airline's request for passport details has been answered. */
  tripShared: boolean;
  /** Jordan: the tax preparer's request has been answered. */
  taxShared: boolean;
  /** The person has been verified. Someone with no Social Security number starts signed in and not verified. */
  verified: boolean;
  /** Ana: the IRS's request for a verified person has been answered. */
  irsShared: boolean;
  /** Copies of cards in a phone's own wallet, each written as the card, a colon and the wallet. */
  copies: string[];
  sound: boolean;
  haptics: boolean;
  /** Goes up by one to replay the wallet's opening. */
  opening: number;
  toast: Toast | null;
};

function fresh(personaId: PersonaId, keep?: State): State {
  return {
    personaId,
    order: PERSONAS[personaId].cards,
    children: PERSONAS[personaId].children,
    childAdded: false,
    childNew: false,
    passAdded: false,
    fresh: null,
    showing: null,
    address: { current: PERSONAS[personaId].identity.currentAddress, pending: null },
    delegates: [],
    log: PERSONAS[personaId].log,
    claimed: false,
    ktnShared: false,
    rentalShared: false,
    tripShared: false,
    taxShared: false,
    verified: !PERSONAS[personaId].itin,
    irsShared: false,
    copies: [],
    sound: keep?.sound ?? true,
    haptics: keep?.haptics ?? true,
    opening: (keep?.opening ?? 0) + (keep ? 1 : 0),
    toast: null,
  };
}

let state: State = fresh('jordan');

const listeners = new Set<() => void>();
function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
const get = () => state;

export function useWallet() {
  return useSyncExternalStore(subscribe, get, get);
}

export function usePersona() {
  return PERSONAS[useWallet().personaId];
}

/** Switches to another sample person. Their wallet starts fresh. */
export function setPersona(id: PersonaId) {
  if (id !== state.personaId) set(fresh(id, state));
}

/** Puts this person's wallet back the way it started. */
export function startOver() {
  set(fresh(state.personaId, state));
}

/**
 * A card as this person holds it. Two cards depend on the person: the Family card counts the children on it,
 * and the parks pass is a lifetime one for a veteran and an annual one for someone serving now.
 */
export function useCard(id: CardId): CardDef {
  const { children, personaId } = useWallet();
  const card = CARDS[id];
  if (id === 'family') return { ...card, issuer: childCount(children.length), face: { ...card.face, fields: [['Children', String(children.length)], ...card.face.fields.slice(1)] } };
  if (id === 'parks') {
    const pass = PERSONAS[personaId].pass;
    if (!pass) return card;
    return { ...card, face: { ...card.face, fields: [['Kind', pass.short], card.face.fields[1], ['Valid thru', pass.thru]] } };
  }
  return card;
}

/** Remembers where the tucked cards sit after one has been moved. */
export function setOrder(order: CardId[]) {
  if (order.join() !== state.order.join()) set({ ...state, order });
}

export function replayOpening() {
  set({ ...state, opening: state.opening + 1 });
}

export function setSound(sound: boolean) {
  set({ ...state, sound });
}

export function setHaptics(haptics: boolean) {
  set({ ...state, haptics });
}

export function addDelegate(d: Omit<Delegate, 'id'>) {
  const id = `d${Date.now()}`;
  set({
    ...state,
    delegates: [...state.delegates, { ...d, id }],
    log: [{ id, icon: 'person', title: `${d.name} acts for you`, what: d.can.join(', '), meta: `${d.agency} · ${d.until}`, status: 'Active', active: true }, ...state.log],
  });
  return id;
}

const ended = (e: LogEntry): LogEntry => ({ ...e, status: 'Ended', active: false, meta: `${e.meta.split(' · ')[0]} · ended today` });

/** Marks the chosen entries as ended and moves them to the top, where the newest things in the log are. */
function endedFirst(log: LogEntry[], chosen: (e: LogEntry) => boolean) {
  return [...log.filter(chosen).map(ended), ...log.filter((e) => !chosen(e))];
}

/** Ends a delegate's access and offers a way back, so a slip of the thumb is not final. */
export function endAccess(id: string) {
  const before = { delegates: state.delegates, log: state.log };
  const who = state.delegates.find((d) => d.id === id);
  if (!who) return;
  set({
    ...state,
    delegates: state.delegates.filter((d) => d.id !== id),
    log: endedFirst(state.log, (e) => e.id === id),
    toast: {
      id: Date.now(),
      text: `Access ended for ${who.name.split(' ')[0]}`,
      action: { label: 'Undo', run: () => set({ ...state, ...before, toast: null }) },
    },
  });
}

export function clearToast(id?: number) {
  if (state.toast && (id === undefined || state.toast.id === id)) set({ ...state, toast: null });
}

export function claimAccount() {
  if (state.claimed) return;
  set({
    ...state,
    claimed: true,
    log: [{ id: 'claim', icon: 'bank', title: 'Trump Accounts', what: 'Identity, authority for Mia, SSN', meta: 'Treasury · one time, today', status: 'Shared', active: false }, ...state.log],
  });
}

export function shareKtn() {
  if (state.ktnShared) return;
  set({
    ...state,
    ktnShared: true,
    log: [{ id: 'ktn', icon: 'plane', title: 'Airline app', what: 'Known Traveler Number, name, birth date', meta: 'DoD · this booking, today', status: 'Shared', active: false }, ...state.log],
  });
}

export function shareRental() {
  if (state.rentalShared) return;
  set({
    ...state,
    rentalShared: true,
    log: [{ id: 'rental', icon: 'id', title: 'Car rental app', what: 'Licensed to drive, over 25, name', meta: 'State DMV · this rental, today', status: 'Shared', active: false }, ...state.log],
  });
}

export function shareTrip() {
  if (state.tripShared) return;
  set({
    ...state,
    tripShared: true,
    log: [{ id: 'trip', icon: 'plane', title: 'Airline app', what: 'Passport number and expiry, name, birth date, nationality', meta: 'State · this flight, today', status: 'Shared', active: false }, ...state.log],
  });
}

/** Shares records with the tax preparer until the filing deadline. Unlike a one-time answer, this stays active. */
export function shareTax(what: string[]) {
  if (state.taxShared) return;
  const list = what.join(', ');
  set({
    ...state,
    taxShared: true,
    log: [{ id: 'tax', icon: 'calc', title: 'Tax preparer app', what: list.charAt(0).toUpperCase() + list.slice(1), meta: 'IRS · ends Apr 15, 2027', status: 'Active', active: true }, ...state.log],
  });
}

/**
 * Verifies someone who has no Social Security number. Three things stood in for it: the chip in their passport,
 * their face against the photo on that chip, and the IRS's own record of their taxpayer number. The taxpayer
 * card joins the pocket.
 */
export function verifyItin() {
  if (state.verified) return;
  set({
    ...state,
    verified: true,
    order: state.order.includes('itin') ? state.order : [...state.order, 'itin'],
    fresh: 'itin',
    log: [{ id: 'verify', icon: 'id', title: 'Identity check', what: 'Passport chip, face, taxpayer ID on record', meta: 'IRS · one time, today', status: 'Shared', active: false }, ...state.log],
  });
}

/** Opens the IRS account. The IRS is told who this is once, and keeps nothing switched on. */
export function shareIrs(what: string[]) {
  if (state.irsShared) return;
  const list = what.join(', ');
  set({
    ...state,
    irsShared: true,
    log: [{ id: 'irs', icon: 'calc', title: 'IRS Online Account', what: list.charAt(0).toUpperCase() + list.slice(1), meta: 'GSA, IRS · one time, today', status: 'Shared', active: false }, ...state.log],
  });
}

/** Signs in to the IRS app from this one. The IRS app gets a verified name and an identifier, and the visit is logged. */
export function signInIrs() {
  set({
    ...state,
    log: [
      { id: 'signin', icon: 'id', title: 'IRS app sign-in', what: 'Verified name, account identifier', meta: 'IRS · Face ID on this phone, today', status: 'Shared', active: false },
      ...state.log.filter((e) => e.id !== 'signin'),
    ],
  });
}

/**
 * Puts a copy of a card in the phone's own wallet. The agency that issued the card issues the copy, so the log
 * names the agency. The copy stays until it is ended, like any other share that is still active.
 */
export function addCopy(card: Copyable, wallet: PhoneWallet) {
  const key = `${card}:${wallet}`;
  if (state.copies.includes(key)) return;
  const title = card === 'person' ? 'Verified person' : CARDS[card].title;
  const from = card === 'person' ? 'GSA' : CARDS[card].from;
  set({
    ...state,
    copies: [...state.copies, key],
    log: [{ id: `copy:${key}`, icon: 'wallet', title: wallet, what: title, meta: `Issued by ${from}`, status: 'Active', active: true }, ...state.log],
  });
}

/** The phone wallets that hold a copy of this card. */
export function useCopies(card: Copyable): PhoneWallet[] {
  const { copies } = useWallet();
  return PHONE_WALLETS.filter((w) => copies.includes(`${card}:${w}`));
}

/** The requests still waiting for an answer. */
export function useAsks(): Ask[] {
  const s = useWallet();
  const answered = { claim: s.claimed, ktn: s.ktnShared, rental: s.rentalShared, trip: s.tripShared, tax: s.taxShared, irs: s.irsShared };
  return PERSONAS[s.personaId].asks.filter((a) => !answered[a.id]);
}

let showings = 0;
/** Puts a code on screen. Showing one to someone is logged like any other share. */
export function show(showing: Showing) {
  showings += 1;
  const what = showing.all ? showing.shown : `${showing.what} · ${showing.shown.toLowerCase()}`;
  set({
    ...state,
    showing,
    log: [{ id: `shown-${showings}`, icon: 'qr', title: 'Shown in person', what, meta: 'A code · today', status: 'Shared', active: false }, ...state.log],
  });
}

/** The code on screen. Opened cold, the code screen shows a sample. */
export function useShowing() {
  return useWallet().showing ?? SAMPLE_SHOWING;
}

/** Adds the parks pass that "Check for cards" found. Getting it meant sharing one fact with the Park Service. */
export function addPass() {
  if (state.passAdded) return;
  const pass = PERSONAS[state.personaId].pass;
  if (!pass) return;
  set({
    ...state,
    passAdded: true,
    order: state.order.includes('parks') ? state.order : [...state.order, 'parks'],
    fresh: 'parks',
    log: [{ id: 'parks', icon: 'doc', title: 'National Park Service', what: pass.proof, meta: `${pass.from} · one time, today`, status: 'Shared', active: false }, ...state.log],
  });
}

/** Adds the sample child to the Family card. The card itself is added if this is the first child. */
export function addChild() {
  if (state.childAdded) return;
  const child = PERSONAS[state.personaId].nextChild;
  set({
    ...state,
    childAdded: true,
    childNew: true,
    children: [...state.children, child],
    order: state.order.includes('family') ? state.order : [...state.order, 'family'],
    fresh: state.order.includes('family') ? state.fresh : 'family',
    log: [{ id: 'child', icon: 'person', title: 'Records check', what: `Parent of ${child.name}: two sources agree`, meta: 'SSA, IRS, State · today', status: 'Shared', active: false }, ...state.log],
  });
}

/** The pocket has shown the new card. */
export function sawCard(id: CardId) {
  if (state.fresh === id) set({ ...state, fresh: null });
}

/** The Family card has shown the new child. */
export function sawChild() {
  if (state.childNew) set({ ...state, childNew: false });
}

/** Names a new current address. It counts once the letter sent there is confirmed. */
export function moveTo(address: string) {
  set({ ...state, address: { ...state.address, pending: address } });
}

export function confirmMove() {
  const { pending } = state.address;
  if (!pending) return;
  set({ ...state, address: { current: pending, pending: null } });
}


/** Ends one share from Activity, with a way back. A delegate's access ends the same way it does on the Delegates screen. */
export function endShare(id: string) {
  if (state.delegates.some((d) => d.id === id)) {
    endAccess(id);
    return;
  }
  const entry = state.log.find((e) => e.id === id && e.active);
  if (!entry) return;
  // Ending a copy in a phone's wallet takes the copy back as well.
  const before = { log: state.log, copies: state.copies };
  set({
    ...state,
    copies: state.copies.filter((key) => `copy:${key}` !== id),
    log: endedFirst(state.log, (e) => e.id === id),
    toast: { id: Date.now(), text: id.startsWith('copy:') ? `Removed from ${entry.title}` : `Ended: ${entry.title}`, action: { label: 'Undo', run: () => set({ ...state, ...before, toast: null }) } },
  });
}

/** Ends everything that is active at once. */
export function endAll() {
  const count = state.log.filter((e) => e.active).length;
  if (!count) return;
  const before = { delegates: state.delegates, log: state.log, copies: state.copies };
  set({
    ...state,
    delegates: [],
    copies: [],
    log: endedFirst(state.log, (e) => e.active),
    toast: { id: Date.now(), text: count === 1 ? 'Ended 1 share' : `Ended all ${count} shares`, action: { label: 'Undo', run: () => set({ ...state, ...before, toast: null }) } },
  });
}

/** Read outside React, for the sound and haptics helpers. */
export const settings = () => ({ sound: state.sound, haptics: state.haptics });
