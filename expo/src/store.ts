// A tiny in-memory store so the prototype remembers what you do while it is open.
// Nothing is saved or sent anywhere.
import { useMemo, useSyncExternalStore } from 'react';

import { accountLabel, CARDS, childCount, PERSONAS, PHONE_WALLETS, type Ask, type BankAccount, type CardDef, type CardId, type Child, type Copyable, type Delegate, type LogEntry, type PersonaId, type PhoneWallet } from './data';

export type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

export type Deposit = { account: BankAccount; step: number | 'deposited' };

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
  log: LogEntry[];
  deposit: Deposit | null;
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
    log: PERSONAS[personaId].log,
    deposit: null,
    claimed: false,
    ktnShared: false,
    rentalShared: false,
    tripShared: false,
    taxShared: false,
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

export function useCard(id: CardId): CardDef {
  const { children, personaId, deposit } = useWallet();
  const card = CARDS[id];
  if (id === 'refund') {
    const { amount } = PERSONAS[personaId].refund;
    const status = !deposit ? 'Claim' : deposit.step === 'deposited' ? 'Deposited' : 'Sending';
    return { ...card, issuer: `IRS · ${amount} · ${status}`, face: { ...card.face, fields: [...card.face.fields, ['Refund', amount]] } };
  }
  if (id === 'family') return { ...card, issuer: childCount(children.length), face: { ...card.face, fields: [['Children', String(children.length)], ...card.face.fields.slice(1)] } };
  if (id === 'parks') {
    const pass = PERSONAS[personaId].pass;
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

let sequence = 0;

export function useDelegates() {
  const { log } = useWallet();
  return useMemo(() => log.flatMap(({ id, delegate, status }) => delegate && status === 'Active' ? [{ ...delegate, id }] : []), [log]);
}

export function addDelegate(delegate: Delegate) {
  const { name, agency, can, until } = delegate;
  if (!can.length || state.log.some((e) => e.status === 'Active' && e.delegate?.name === name)) return;
  set({
    ...state,
    toast: null,
    log: [{
      id: `delegate-${++sequence}`, icon: 'person', title: `${name} acts for you`, what: can.join(', '),
      meta: `${agency} · ${until}`, status: 'Active', delegate,
    }, ...state.log],
  });
}

export function clearToast(id?: number) {
  if (state.toast && (id === undefined || state.toast.id === id)) set({ ...state, toast: null });
}

export function approveRefund(account: BankAccount) {
  if (state.deposit || !account.bank.instant || !PERSONAS[state.personaId].refund.accounts.includes(account)) return;
  set({ ...state, deposit: { account, step: 0 } });
}

export function recordDeposit(account: BankAccount, step: Deposit['step']) {
  const pending = state.deposit;
  if (pending?.account !== account || pending.step === 'deposited') return;
  const deposit = { account, step };
  if (step !== 'deposited') {
    if (step > pending.step) set({ ...state, deposit });
    return;
  }
  const { refund } = PERSONAS[state.personaId];
  set({
    ...state,
    deposit,
    log: [{
      id: 'refund',
      icon: 'bank',
      title: 'IRS tax refund',
      what: `${refund.amount} to ${account.bank.name} · ${accountLabel(account)}`,
      meta: 'Treasury · FedNow · today',
      status: 'Deposited',
    }, ...state.log],
  });
}

export function claimAccount() {
  if (state.claimed) return;
  set({
    ...state,
    claimed: true,
    log: [{ id: 'claim', icon: 'bank', title: 'Trump Accounts', what: 'Identity, authority for Mia, SSN', meta: 'Treasury · one time, today', status: 'Shared' }, ...state.log],
  });
}

export function shareKtn() {
  if (state.ktnShared) return;
  set({
    ...state,
    ktnShared: true,
    log: [{ id: 'ktn', icon: 'plane', title: 'Airline app', what: 'Known Traveler Number, name, birth date', meta: 'DoD · this booking, today', status: 'Shared' }, ...state.log],
  });
}

export function shareRental() {
  if (state.rentalShared) return;
  set({
    ...state,
    rentalShared: true,
    log: [{ id: 'rental', icon: 'id', title: 'Car rental app', what: 'Licensed to drive, over 25, name', meta: 'State DMV · this rental, today', status: 'Shared' }, ...state.log],
  });
}

export function shareTrip() {
  if (state.tripShared) return;
  set({
    ...state,
    tripShared: true,
    log: [{ id: 'trip', icon: 'plane', title: 'Airline app', what: 'Passport number and expiry, name, birth date, nationality', meta: 'State · this flight, today', status: 'Shared' }, ...state.log],
  });
}

/** Shares records with the tax preparer until the filing deadline. Unlike a one-time answer, this stays active. */
export function shareTax(what: string[]) {
  if (state.taxShared) return;
  const list = what.join(', ');
  set({
    ...state,
    taxShared: true,
    log: [{ id: 'tax', icon: 'calc', title: 'Tax preparer app', what: list.charAt(0).toUpperCase() + list.slice(1), meta: 'IRS · ends Apr 15, 2027', status: 'Active' }, ...state.log],
  });
}

/**
 * Puts a copy of a card in the phone's own wallet. The agency that issued the card issues the copy, so the log
 * names the agency. The copy stays until it is ended, like any other share that is still active.
 */
export function addCopy(card: Copyable, wallet: PhoneWallet) {
  if (card !== 'person' && !state.order.includes(card)) return;
  if (state.log.some((e) => e.status === 'Active' && e.copy === card && e.title === wallet)) return;
  const title = card === 'person' ? 'Verified person' : CARDS[card].title;
  const from = card === 'person' ? 'GSA' : CARDS[card].from;
  set({
    ...state,
    toast: null,
    log: [{ id: `copy-${++sequence}`, copy: card, icon: 'wallet', title: wallet, what: title, meta: `Issued by ${from}`, status: 'Active' }, ...state.log],
  });
}

/** The phone wallets that hold a copy of this card. */
export function useCopies(card: Copyable): PhoneWallet[] {
  const { log } = useWallet();
  return PHONE_WALLETS.filter((w) => log.some((e) => e.status === 'Active' && e.copy === card && e.title === w));
}

/** The requests still waiting for an answer. */
export function useAsks(): Ask[] {
  const s = useWallet();
  const answered = { claim: s.claimed, ktn: s.ktnShared, rental: s.rentalShared, trip: s.tripShared, tax: s.taxShared };
  return PERSONAS[s.personaId].asks.filter((a) => !answered[a.id]);
}

/** Puts a code on screen. Showing one to someone is logged like any other share. */
export function show(showing: Showing) {
  const what = showing.all ? showing.shown : `${showing.what} · ${showing.shown.toLowerCase()}`;
  set({
    ...state,
    showing,
    log: [{ id: `shown-${++sequence}`, icon: 'qr', title: 'Shown in person', what, meta: 'A code · today', status: 'Shared' }, ...state.log],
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
  set({
    ...state,
    passAdded: true,
    order: state.order.includes('parks') ? state.order : [...state.order, 'parks'],
    fresh: 'parks',
    log: [{ id: 'parks', icon: 'doc', title: 'National Park Service', what: pass.proof, meta: `${pass.from} · one time, today`, status: 'Shared' }, ...state.log],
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
    log: [{ id: 'child', icon: 'person', title: 'Records check', what: `Parent of ${child.name}: two sources agree`, meta: 'SSA, IRS, State · today', status: 'Shared' }, ...state.log],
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

function end(entries: LogEntry[], text: string) {
  const id = ++sequence;
  const original = new Map(entries.map((e) => [e.id, e]));
  const ended = entries.map((e): LogEntry => ({ ...e, status: 'Ended', meta: `${e.meta.split(' · ')[0]} · ended today` }));
  const undo = () => {
    if (state.toast?.id !== id) return;
    set({ ...state, toast: null, log: state.log.map((e) => original.get(e.id) ?? e) });
  };
  set({
    ...state,
    log: [...ended, ...state.log.filter((e) => !original.has(e.id))],
    toast: { id, text, action: { label: 'Undo', run: undo } },
  });
}

export function endShare(id: string) {
  const entry = state.log.find((e) => e.id === id && e.status === 'Active');
  if (!entry) return;
  const text = entry.delegate ? `Access ended for ${entry.delegate.name.split(' ')[0]}`
    : entry.copy ? `Removed from ${entry.title}` : `Ended: ${entry.title}`;
  end([entry], text);
}

export function endAll() {
  const active = state.log.filter((e) => e.status === 'Active');
  if (active.length) end(active, active.length === 1 ? 'Ended 1 share' : `Ended all ${active.length} shares`);
}

/** Read outside React, for the sound and haptics helpers. */
export const settings = () => ({ sound: state.sound, haptics: state.haptics });
