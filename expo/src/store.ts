import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { accountLabel, CARDS, childCount, PERSONAS, PHONE_WALLETS, type Ask, type AskId, type BankAccount, type CardDef, type CardId, type Child, type Copyable, type Delegate, type IncomeChange, type LogEntry, type PersonaId, type PhoneWallet } from './data';
import { incomeAnswer, program, returnStatus, type IncomeProof, type Outcome } from './proof/income';
import { askForIncome, receiveIncome } from './proof/income-link';
import { paired } from './proof/simulator';
import { options, type Method } from './proof/options';

export type Ended = { text: string; undo: () => void };

export type Deposit = { account: BankAccount; step: number | 'deposited' };

/** What a code is showing: the claim, what goes with it, and what the person checking it reads. */
export type Showing = {
  source?: Copyable;
  recipient?: string;
  validUntil?: number;
  checkpoint?: 'QR' | 'Tap';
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

export const CODE_SECONDS = 60;

export type Proof = 'utah' | Method;

export type Session = {
  id: number;
  started: number;
  confirmation: 'verified' | 'pending' | 'confirmed';
  ended?: { at: number; reason: 'reported' | 'signout' | 'activity' };
};

export type Renewal = {
  records: 'agree' | 'differ';
  change: IncomeChange | null;
  status: 'due' | 'declined' | 'renewed' | 'follow';
  covered: string[];
  snap: boolean;
  alert: boolean;
};

type State = {
  surface: 'irs' | 'login' | 'wallet' | 'review';
  sessions: Session[];
  proof: Proof | 'preset' | null;
  personaId: PersonaId;
  /** The tucked cards, back to front. It starts as the person's own order and changes when a card is moved. */
  order: CardId[];
  /** The children on the Family card. */
  children: Child[];
  /** That child has not been seen on the Family card yet, so the card can point them out. */
  childNew: boolean;
  fresh: CardId | null;
  /** What the code on screen is showing. */
  showing: (Showing & { expiresAt: number }) | null;
  /** Where the person lives now, and an address that is waiting for its letter to be confirmed. */
  address: { current: string; pending: string | null };
  log: LogEntry[];
  deposit: Deposit | null;
  income: IncomeProof | null;
  renewal: Renewal | null;
  sound: boolean;
  haptics: boolean;
  /** Goes up by one to replay the wallet's opening. */
  opening: number;
};

function fresh(personaId: PersonaId, keep?: State, proof: State['proof'] = 'preset'): State {
  return {
    surface: proof === 'preset' ? 'wallet' : 'irs',
    sessions: [],
    proof,
    personaId,
    order: proof ? PERSONAS[personaId].cards : [],
    children: proof ? PERSONAS[personaId].children : [],
    childNew: false,
    fresh: null,
    showing: null,
    address: { current: PERSONAS[personaId].identity.currentAddress, pending: null },
    log: proof ? PERSONAS[personaId].log : [],
    deposit: null,
    income: null,
    renewal: proof && PERSONAS[personaId].review
      ? { records: keep?.renewal?.records ?? records, change: null, status: 'due', covered: [], snap: false, alert: proof === 'preset' && alerts }
      : null,
    sound: keep?.sound ?? true,
    haptics: keep?.haptics ?? true,
    opening: (keep?.opening ?? 0) + (keep ? 1 : 0),
  };
}

const start = paired ? 'verified' : typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('start');
const alerts = start === 'renewal' || start === 'mismatch';
const records: Renewal['records'] = start === 'mismatch' ? 'differ' : 'agree';
let sequence = 0;
let state: State = fresh(start === 'casey' ? 'casey' : 'jordan', undefined, start === 'verified' || start === 'income' || alerts ? 'preset' : null);
let receipt: Promise<IncomeProof | Outcome> | undefined;
{
  const received = receiveIncome<{ wallet: State; sequence: number }>();
  const saved = received?.snapshot;
  const wallet = saved?.wallet;
  if (saved && Number.isSafeInteger(saved.sequence) && wallet?.surface === 'wallet' && wallet.proof &&
      Object.hasOwn(PERSONAS, wallet.personaId) && Array.isArray(wallet.sessions) && Array.isArray(wallet.log) &&
      Array.isArray(wallet.children) && wallet.address && Array.isArray(wallet.order) &&
      wallet.order.every((id) => Object.hasOwn(CARDS, id)) && wallet.order.includes('income') === !!wallet.income?.attribute) {
    state = wallet;
    sequence = saved.sequence;
    receipt = received?.result;
  } else if (received) {
    receipt = Promise.resolve('invalid');
  }
}

export function takeIncomeReply() {
  const reply = receipt;
  receipt = undefined;
  return reply;
}

export function openIssuer(signal: AbortSignal) {
  return askForIncome(signal, () => ({ wallet: state, sequence }));
}

export function recordSignIn() {
  const entry: LogEntry = {
    id: 'sign-in-' + ++sequence, title: 'IRS app', icon: 'id', status: 'Shared',
    what: 'Verified name and account identifier', meta: 'Today · signed in with Face ID',
  };
  set({ ...state, log: [entry, ...state.log] });
}

export function saveIncome(income: IncomeProof | 'declined') {
  if (!state.proof) return;
  const entry: LogEntry = {
    id: 'income-' + ++sequence, title: 'IRS income proof', icon: 'doc',
    what: income === 'declined' ? 'Nothing shared' : '2025 AGI under $55,000? ' + incomeAnswer(income.attribute) + ' · ' + returnStatus(income.attribute),
    meta: income === 'declined' ? 'Today' : program.purpose + ' · on this device',
    status: income === 'declined' ? 'Declined' : 'Verified',
  };
  const log = [entry, ...state.log];
  if (income === 'declined') return set({ ...state, log });
  const held = state.order.includes('income');
  set({ ...state, income, log, order: held ? state.order : [...state.order, 'income'], fresh: held ? state.fresh : 'income' });
}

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

export function useFamily() {
  const { personaId, children, childNew } = useWallet();
  const person = PERSONAS[personaId];
  return { person, children, childNew, childAdded: children.includes(person.nextChild) };
}

export function usePersona() {
  return PERSONAS[useWallet().personaId];
}

/** Switches to another sample person. Their wallet starts fresh. */
export function setPersona(id: PersonaId) {
  if (id === state.personaId) return;
  const next = fresh(id, state, state.proof ? 'preset' : null);
  set(state.surface === 'login' ? { ...next, surface: 'login' } : next);
}

/** Puts this person's wallet back the way it started. */
export function startOver() {
  set(fresh(state.personaId, state));
}

export function startUnverified() {
  set(fresh(state.personaId, state, null));
}

export function openPreset() {
  set(fresh(state.personaId, state));
}

export function finishVerification(proof: Proof) {
  if (state.proof || (proof === 'utah' && state.personaId !== 'jordan')) return;
  const wallet = fresh(state.personaId, state, proof);
  set({
    ...wallet,
    sessions: [newSession('verified')],
    log: [{
      id: 'proof', icon: 'id', title: 'Identity verified', status: 'Verified',
      what: proof === 'utah' ? 'Utah digital identity · signature checked' : options[proof].title, meta: 'Login.gov · IAL2 · today',
    }, ...wallet.log],
  });
}

export function useCard(id: CardId): CardDef {
  const { children, personaId, deposit, renewal } = useWallet();
  const card = CARDS[id];
  if (id === 'license') return { ...card, issuer: PERSONAS[personaId].license.issuer };
  if (id === 'refund') {
    const { amount } = PERSONAS[personaId].refund;
    const status = !deposit ? 'Claim' : deposit.step === 'deposited' ? 'Deposited' : 'Sending';
    return { ...card, issuer: `IRS · ${amount} · ${status}` };
  }
  if (id === 'family') return { ...card, issuer: childCount(children.length) };
  if (id === 'income') return { ...card, issuer: 'IRS · 2025 AGI' };
  if (id === 'medicaid') return { ...card, issuer: renewal?.status === 'renewed' ? 'DWS · Renewed' : 'DWS · In review' };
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

function newSession(confirmation: Session['confirmation']): Session {
  return { id: ++sequence, started: Date.now(), confirmation };
}

export function continueWithLogin() {
  if (state.surface !== 'irs' || state.sessions.some((s) => !s.ended)) return;
  if (state.proof) set({ ...state, sessions: [newSession('pending'), ...state.sessions] });
  else set({ ...state, surface: 'login' });
}

export function goToIRS() {
  set({ ...state, surface: 'irs' });
}

export function goToWallet() {
  if (state.proof) set({ ...state, surface: 'wallet' });
}

export function reviewSession(id: number) {
  const session = state.sessions[0];
  if (session?.id !== id || session.ended || session.confirmation !== 'pending') return;
  set({ ...state, surface: 'review' });
}

export function confirmSession(id: number) {
  const [session, ...rest] = state.sessions;
  if (session?.id !== id || session.ended || state.surface !== 'review') return;
  set({ ...state, surface: 'irs', sessions: [{ ...session, confirmation: 'confirmed' }, ...rest] });
}

export function endSession(id: number, reason: NonNullable<Session['ended']>['reason']) {
  const [session, ...rest] = state.sessions;
  if (session?.id !== id || session.ended) return;
  const ended = { at: Date.now(), reason };
  set({ ...state, surface: reason === 'activity' ? state.surface : 'irs', sessions: [{ ...session, ended }, ...rest] });
}

export function sessionTime(ms: number) {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function useDelegates() {
  const { log } = useWallet();
  return useMemo(() => log.flatMap(({ id, delegate, status }) => delegate && status === 'Active' ? [{ ...delegate, id }] : []), [log]);
}

export function addDelegate(delegate: Delegate) {
  const { name, agency, can, until } = delegate;
  if (!can.length || state.log.some((e) => e.status === 'Active' && e.delegate?.name === name)) return;
  set({
    ...state,
    log: [{
      id: `delegate-${++sequence}`, icon: 'person', title: `${name} acts for you`, what: can.join(', '),
      meta: `${agency} · ${until}`, status: 'Active', delegate,
    }, ...state.log],
  });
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

export function useReview() {
  const { renewal, personaId } = useWallet();
  const review = PERSONAS[personaId].review;
  return renewal && review ? { renewal, review } : null;
}

export function dismissReviewAlert() {
  if (state.renewal?.alert) set({ ...state, renewal: { ...state.renewal, alert: false } });
}

export function reportChange(change: IncomeChange | null) {
  const { renewal } = state;
  if (!renewal || renewal.status === 'renewed' || renewal.status === 'follow') return;
  set({ ...state, renewal: { ...renewal, change } });
}

export function startReview(differ: boolean) {
  const next = fresh(state.personaId, state);
  if (next.renewal) set({ ...next, renewal: { ...next.renewal, records: differ ? 'differ' : 'agree', alert: true } });
}

const REVIEW = { id: 'renewal', icon: 'health', title: 'Utah Medicaid review' } as const;

export function declineReview() {
  const { renewal } = state;
  if (!renewal || renewal.status !== 'due') return;
  set({
    ...state,
    renewal: { ...renewal, status: 'declined', change: null, alert: false },
    log: [{ ...REVIEW, what: 'Nothing shared', meta: 'DWS · today', status: 'Declined' }, ...state.log],
  });
}

export function completeReview() {
  const { renewal } = state;
  if (!renewal || renewal.status === 'renewed' || renewal.status === 'follow') return;
  const follow = renewal.records === 'differ' || !!renewal.change;
  const what = ['Identity', 'household', 'address', 'income', 'other coverage', ...(renewal.change ? ['the change you reported'] : [])].join(', ');
  set({
    ...state,
    renewal: { ...renewal, status: follow ? 'follow' : 'renewed', covered: state.children.map((c) => c.name), alert: false },
    order: [...state.order, 'medicaid'],
    fresh: 'medicaid',
    log: [{ ...REVIEW, what, meta: 'DWS, IRS · one time, today', status: 'Shared' }, ...state.log],
  });
}

export function approveSnap() {
  const { renewal } = state;
  if (renewal?.status !== 'renewed' || renewal.snap) return;
  set({
    ...state,
    renewal: { ...renewal, snap: true },
    log: [{ id: 'snap', icon: 'doc', title: 'Utah SNAP review', what: 'The facts from your Medicaid review', meta: 'DWS · one time, today', status: 'Shared' }, ...state.log],
  });
}

export function answerRequest(id: AskId, shared?: string[]) {
  if (!state.proof) return;
  const ask = PERSONAS[state.personaId].asks.find((a) => a.id === id);
  const last = state.log.find((e) => e.request === id);
  if (!ask || (last && (last.status !== 'Declined' || !shared))) return;
  const entry: LogEntry = {
    id: `request-${++sequence}`,
    request: id,
    icon: ask.icon,
    title: ask.title,
    what: shared ? shared.join(', ') : 'Nothing shared',
    meta: shared ? ask.meta : 'Today',
    status: !shared ? 'Declined' : id === 'tax' ? 'Active' : 'Shared',
  };
  set({ ...state, log: [entry, ...state.log] });
}

export function recordArrival() {
  if (!state.proof || !state.order.includes('passport') || state.log.some((e) => e.id === 'arrival')) return;
  const entry: LogEntry = {
    id: 'arrival', icon: 'plane', title: 'U.S. Customs and Border Protection',
    what: 'Passport details, photo, arrival and declaration',
    meta: 'Mobile Passport Control · one arrival, today', status: 'Shared',
  };
  set({ ...state, log: [entry, ...state.log] });
}

export function useAnswer(id?: AskId) {
  const { log } = useWallet();
  return id && log.find((e) => e.request === id)?.status;
}

/**
 * Puts a copy of a card in the phone's own wallet. The agency that issued the card issues the copy, so the log
 * names the agency. The copy stays until it is ended, like any other share that is still active.
 */
export function addCopy(card: Copyable, wallet: PhoneWallet) {
  if (card !== 'person' && !state.order.includes(card)) return;
  if (state.log.some((e) => e.status === 'Active' && e.copy === card && e.title === wallet)) return;
  const title = card === 'person' ? 'Verified person' : CARDS[card].title;
  const from = card === 'person' ? 'GSA' : card === 'license' ? PERSONAS[state.personaId].license.issuer : CARDS[card].from;
  set({
    ...state,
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
  const { log, personaId } = useWallet();
  return PERSONAS[personaId].asks.filter((ask) => !log.some((e) => e.request === ask.id));
}

/** Puts a code on screen. Showing one to someone is logged like any other share. */
export function show(showing: Showing) {
  if (!state.proof) return;
  const what = `${showing.what} · ${showing.shown}`;
  const title = showing.recipient ?? (showing.checkpoint ? 'TSA checkpoint' : 'Shown in person');
  const meta = showing.checkpoint ? `${showing.checkpoint} · one check, today` : 'A code · today';
  set({
    ...state,
    showing: { ...showing, expiresAt: Math.min(Date.now() + CODE_SECONDS * 1000, showing.validUntil ?? Infinity) },
    log: [{ id: `shown-${++sequence}`, icon: 'qr', title, what, meta, status: 'Shared' }, ...state.log],
  });
}

export function clearShowing() {
  if (state.showing) set({ ...state, showing: null });
}

export function renewCode() {
  if (state.showing) set({ ...state, showing: { ...state.showing, expiresAt: Math.min(Date.now() + CODE_SECONDS * 1000, state.showing.validUntil ?? Infinity) } });
}

export function useShowing() {
  const { showing } = useWallet();
  const expiresAt = showing?.expiresAt ?? 0;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= expiresAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  const left = Math.min(CODE_SECONDS, Math.max(0, Math.ceil((expiresAt - now) / 1000)));
  return { showing, left, expiredProof: !!showing?.validUntil && showing.validUntil <= now };
}

/** Adds the parks pass that "Check for cards" found. Getting it meant sharing one fact with the Park Service. */
export function addPass() {
  if (state.order.includes('parks')) return;
  const pass = PERSONAS[state.personaId].pass;
  set({
    ...state,
    order: [...state.order, 'parks'],
    fresh: 'parks',
    log: [{ id: 'parks', icon: 'doc', title: 'National Park Service', what: pass.proof, meta: `${pass.from} · one time, today`, status: 'Shared' }, ...state.log],
  });
}

/** Adds the sample child to the Family card. The card itself is added if this is the first child. */
export function addChild() {
  const child = PERSONAS[state.personaId].nextChild;
  if (state.children.includes(child)) return;
  set({
    ...state,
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

function end(entries: LogEntry[], text: string): Ended {
  const ended = entries.map((e): LogEntry => ({ ...e, status: 'Ended', meta: `${e.meta.split(' · ')[0]} · ended today` }));
  const originals = new Map(ended.map((e, i) => [e, entries[i]]));
  set({ ...state, log: [...ended, ...state.log.filter((e) => !entries.includes(e))] });
  return { text, undo: () => set({ ...state, log: state.log.map((e) => originals.get(e) ?? e) }) };
}

export function endShare(id: string) {
  const entry = state.log.find((e) => e.id === id && e.status === 'Active');
  if (!entry) return;
  const text = entry.delegate ? `Access ended for ${entry.delegate.name.split(' ')[0]}`
    : entry.copy ? `Removed from ${entry.title}` : `Ended: ${entry.title}`;
  return end([entry], text);
}

export function endAll() {
  const active = state.log.filter((e) => e.status === 'Active');
  if (active.length) return end(active, active.length === 1 ? 'Ended 1 share' : `Ended all ${active.length} shares`);
}

/** Read outside React, for the sound and haptics helpers. */
export const settings = () => ({ sound: state.sound, haptics: state.haptics });
