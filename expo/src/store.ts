// A tiny in-memory store so the prototype remembers what you do while it is open.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { Format } from './records/export';
import type { Body } from './notify/directory';
import { defaultAlerts, seedNotices, type Alerts, type Notice, type Reason } from './notify/model';
import { scenario, scenarioFor, type Scenario, type ScenarioId } from './scenarios';
import { activeShare, mailShares, origin, recordRequests, type Address, type Delivery, type RecordRequestId } from './records/routes';
import { familyFields, isEarnings, sampleFiles, TODAY, type AgencyFile, type Files, type RecordId } from './records/files';
import { accountLabel, CARDS, childCount, PERSONAS, PHONE_WALLETS, type Ask, type AskId, type BankAccount, type CardDef, type CardId, type Child, type Copyable, type Delegate, type IncomeChange, type LogEntry, type PersonaId, type PhoneWallet } from './data';
import { incomeAnswer, program, returnStatus, type IncomeProof, type Outcome } from './proof/income';
import { askForIncome, receiveIncome } from './proof/income-link';
import { freshSignIn, type SignIn } from './proof/app-link';
import { returnSignIn } from './proof/simulator';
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
  /** Who it is shown to, when they asked for it. */
  to?: string;
  /** A credential whose issuer signature the reader checks. */
  signed?: 'marriage';
};

export const CODE_SECONDS = 60;

export type Proof = 'utah' | 'itin' | Method;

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

export type Handoff = {
  step: 'opening' | 'face' | 'retry' | 'review' | 'sending' | 'failed' | 'expired' | 'rejected' | 'different';
  request?: SignIn;
};

type State = {
  surface: 'irs' | 'login' | 'wallet' | 'review';
  scenario: ScenarioId | null;
  handoff: Handoff | null;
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
  address: Address;
  files: Files;
  copies: Files;
  sending: { delivery: Delivery; step: number } | null;
  log: LogEntry[];
  deposit: Deposit | null;
  income: IncomeProof | null;
  renewal: Renewal | null;
  /** What agencies sent through Login.gov, newest first, and the ones the person has looked at. */
  notices: Notice[];
  seen: string[];
  alerts: Alerts;
  sound: boolean;
  haptics: boolean;
  /** Goes up by one to replay the wallet's opening. */
  opening: number;
  /** America.gov's connection: the agencies it may ask for this person, its entry in Activity, and where it updated the address. */
  america: America | null;
};

export type AmericaAgency = 'irs' | 'ssa' | 'va' | 'state';
/** What the assistant can ask for. Each is asked for when it is first needed, never up front. */
export type AmericaTask = 'refund' | 'passport' | 'address';
export type America = {
  entry: string;
  /** Agencies the person said the assistant may always ask, each with its own line in Activity. */
  always: { agency: AmericaAgency; entry: string }[];
  /** The request waiting for the person in Login.gov, and how each request was answered. */
  pending: AmericaTask | null;
  answered: Partial<Record<AmericaTask, 'allowed' | 'declined'>>;
  updated: AmericaAgency[];
};

function fresh(personaId: PersonaId, keep?: State, proof: State['proof'] = 'preset'): State {
  return {
    surface: proof === 'preset' ? 'wallet' : 'irs',
    scenario: keep && keep.personaId === personaId ? keep.scenario : null,
    handoff: null,
    sessions: [],
    proof,
    personaId,
    order: proof ? PERSONAS[personaId].cards : [],
    children: proof ? PERSONAS[personaId].children : [],
    childNew: false,
    fresh: null,
    showing: null,
    address: { current: PERSONAS[personaId].identity.currentAddress, pending: null, version: 0 },
    files: sampleFiles(PERSONAS[personaId]),
    copies: {},
    sending: null,
    log: proof ? PERSONAS[personaId].log : [],
    deposit: null,
    income: null,
    renewal: proof && PERSONAS[personaId].review
      ? { records: keep?.renewal?.records ?? chosen.records ?? 'agree', change: null, status: 'due', covered: [], snap: false, alert: proof === 'preset' && chosen.alert === true }
      : null,
    notices: proof === 'preset' && chosen.id === 'notices' && !connected ? seedNotices(Date.now()) : [],
    seen: [],
    alerts: defaultAlerts(),
    sound: keep?.sound ?? true,
    haptics: keep?.haptics ?? true,
    opening: (keep?.opening ?? 0) + (keep ? 1 : 0),
    america: null,
  };
}

const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const start = query?.get('authorization') ? 'api' : query?.get('start') ?? null;
export const namedStart = start !== null || Boolean(process.env.EXPO_PUBLIC_START_AT);
const connected = query?.has('notify') ?? false;
let chosen = scenarioFor(start);
let sequence = 0;
let state: State = begin(chosen);
let landing = chosen.lands && chosen.id !== 'income' ? chosen.lands : null;

function begin(to: Scenario, keep?: State): State {
  chosen = to;
  return { ...fresh(to.person, keep, to.verified ? 'preset' : null), scenario: to.id };
}

export function chooseScenario(id: ScenarioId) {
  const to = scenario(id);
  const kept = state.renewal ? { ...state, renewal: null } : state;
  landing = to.lands ?? null;
  set(begin(to, kept));
}

export function takeLanding() {
  const to = landing;
  landing = null;
  return to;
}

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

export const resumingIncome = !!receipt;

export function takeIncomeReply() {
  const reply = receipt;
  receipt = undefined;
  return reply;
}

export function openIssuer(signal: AbortSignal) {
  return askForIncome(signal, () => ({ wallet: state, sequence }));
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
      what: proof === 'utah' ? 'Utah digital identity · signature checked' : proof === 'itin' ? 'Passport chip, face, taxpayer ID on record' : options[proof].title, meta: 'Login.gov · IAL2 · today',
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
  if (state.surface !== 'irs' || state.handoff || state.sessions.some((s) => !s.ended)) return;
  const handoff: Handoff = { step: 'opening' };
  if (Platform.OS !== 'web') set({ ...state, handoff });
  else if (state.proof) set({ ...state, handoff, sessions: [newSession('pending'), ...state.sessions] });
  else set({ ...state, handoff, surface: 'login' });
}

export function beginAppSignIn(request: SignIn | undefined, initial: boolean) {
  if (state.handoff?.step === 'sending' || (!request && state.handoff)) return;
  if (!request) return set({ ...state, handoff: { step: 'rejected' } });
  const first = state.scenario === 'first' && state.surface === 'irs' && !state.proof;
  const wallet = initial || first ? begin(scenario('verified'), state) : state;
  const eligible = wallet.proof && wallet.personaId === 'jordan';
  set({ ...wallet, handoff: { step: eligible ? 'opening' : 'different', request } });
}

export function changeHandoff(current: Handoff, step: Handoff['step'] | null) {
  if (state.handoff !== current) return;
  const next = step && { ...current, step };
  set({ ...state, handoff: next });
  return next;
}

export function advanceHandoff(current: Handoff) {
  if (current !== state.handoff) return;
  if (current.request && !freshSignIn(current.request)) return changeHandoff(current, 'expired');
  if (current.step === 'opening' || current.step === 'retry') return changeHandoff(current, 'face');
  if (current.step !== 'face') return;
  if (current.request) return changeHandoff(current, 'review');
  if (Platform.OS === 'web') return changeHandoff(current, null);
  if (state.proof) set({ ...state, handoff: null, sessions: [newSession('pending'), ...state.sessions] });
  else set({ ...state, handoff: null, surface: 'login' });
}

export async function finishHandoff(current: Handoff, confirm = false) {
  if (current !== state.handoff || current.step === 'sending') return;
  const { request } = current;
  if (!request || current.step === 'expired' || current.step === 'failed') {
    changeHandoff(current, null);
    return;
  }
  if (confirm && (current.step !== 'review' || !state.proof || state.personaId !== 'jordan')) return;
  const sending = changeHandoff(current, 'sending');
  if (!sending) return;
  try {
    await returnSignIn(request, confirm ? PERSONAS[state.personaId].name : undefined);
    if (state.handoff !== sending) return;
    if (confirm) {
      const entry: LogEntry = {
        id: 'sign-in-' + ++sequence, title: 'IRS app', icon: 'id', status: 'Shared',
        what: 'Verified name and account identifier', meta: 'Today · signed in with Face ID',
      };
      set({ ...state, handoff: null, log: [entry, ...state.log] });
    } else changeHandoff(sending, null);
  } catch {
    changeHandoff(sending, freshSignIn(request) ? 'failed' : 'expired');
  }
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

export function pullRecord(id: RecordId, file: AgencyFile) {
  if (state.files[id] !== file || state.copies[id] === file) return;
  set({
    ...state,
    copies: { ...state.copies, [id]: file },
    log: [{
      id: `pull-${++sequence}`, icon: 'doc', title: file.agency, what: file.title,
      meta: `Your wallet only · ${TODAY}`, status: 'Pulled', pull: id,
    }, ...state.log],
  });
}

export function exportRecord(id: RecordId, copy: AgencyFile, format: Format) {
  if (state.copies[id] !== copy) return;
  set({
    ...state,
    log: [{
      id: `export-${++sequence}`, icon: 'doc', title: `${copy.short} · ${format}`,
      what: 'Your wallet can’t see where the file went.',
      meta: `${copy.title} · ${TODAY}`, status: 'Exported',
    }, ...state.log],
  });
}

function waitingForAnswer({ files, log, address, sending }: State) {
  return recordRequests(files, log, address).filter((request) => request.id !== sending?.delivery.plan.id);
}

export function useRecordRequests() {
  return waitingForAnswer(useWallet());
}

export function dismissRecordRequest(id: RecordRequestId) {
  const request = waitingForAnswer(state).find((item) => item.id === id);
  if (!request) return;
  const title = state.files[request.to]!.short;
  set({
    ...state,
    log: [{
      id: `decision-${++sequence}`, request: id, title: `${title} request`, icon: 'building',
      what: 'Nothing shared', meta: `${request.summary} · ${TODAY}`,
      status: request.blocked ? 'Blocked' : 'Declined',
    }, ...state.log],
  });
}

export function approveDelivery(id: RecordRequestId, chosen: string[], ongoing: boolean) {
  if (state.sending) return;
  const plan = waitingForAnswer(state).find((item) => item.id === id);
  if (!plan || plan.blocked) return;
  const file = origin(plan.from, state.files, state.address.current);
  if (!file || chosen.some((key) => !plan.fields.includes(key))) return;
  if (ongoing && (!plan.ongoing || activeShare(plan, state.log))) return;
  if (chosen.filter(isEarnings).length > 1) return;
  if (plan.fields.some((key) => !plan.optional?.includes(key) && !chosen.includes(key))) return;
  const facts: Delivery['facts'] = plan.fields.filter((key) => chosen.includes(key)).map((key) => [key, file.fields[key]]);
  if (!facts.length || facts.some(([, value]) => !value)) return;
  const updates = plan.from === 'verified' ? mailShares(state.log) : [];
  const delivery = { id: `approval-${++sequence}`, plan, facts: plan.refusal ? [] : facts, ongoing, updates };
  set({ ...state, sending: { delivery, step: 0 } });
  return delivery;
}

export function advanceDelivery(delivery: Delivery, step: number) {
  if (state.sending?.delivery !== delivery || state.sending.step >= step) return;
  const { plan, ongoing, facts, updates } = delivery;
  if (step < 3 + updates.length) {
    set({ ...state, sending: { delivery, step } });
    return;
  }
  const { refusal, correction, update } = plan;
  const files = { ...state.files };
  const direct = { to: plan.to, purpose: plan.purpose, from: plan.from, automatic: false };
  const later = updates.filter((share) => state.log.some((e) => e.id === share.id && e.status === 'Active'))
    .map((share) => ({ ...share, from: 'usps' as const, automatic: true }));
  const entries = [direct, ...later].map(({ to, purpose, from, automatic }): LogEntry => {
    const agency = files[to]!;
    const value = facts.find(([key]) => key === update)?.[1];
    if (!refusal && update && value && value !== agency.fields[update]) {
      const forwarding: AgencyFile['fields'] = to === 'usps' ? { From: agency.fields[update], 'Start date': TODAY } : {};
      files[to] = { ...agency, fields: { ...agency.fields, ...forwarding, [update]: value }, updated: TODAY };
    }
    const access = refusal ? 'No access' : correction ? 'Correction requested' : ongoing ? 'Ongoing' : automatic ? 'Automatic update' : 'Once';
    const sender = origin(from, files, state.address.current)!.short;
    return {
      id: `${delivery.id}-${to}`, title: `${sender}${automatic ? ' update' : ''} to ${agency.short}`, icon: 'doc',
      what: refusal ? 'Nothing shared' : facts.map(([key]) => key === 'Parent of' ? 'Family link' : key).join(', '),
      meta: `${access} · Requested by ${agency.short} · ${TODAY}`,
      status: refusal ? 'Refused' : correction ? 'In review' : ongoing ? 'Active' : 'Shared',
      request: automatic ? undefined : plan.id,
      receipt: { from, to, purpose, facts, refusal, correction, updated: from === 'verified' ? TODAY : files[from]?.updated },
    };
  });
  set({ ...state, files, sending: null, log: [...entries, ...state.log] });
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
  const title = showing.recipient ?? (showing.checkpoint ? 'TSA checkpoint' : showing.to ?? 'Shown in person');
  const meta = showing.checkpoint ? `${showing.checkpoint} · one check, today` : 'A code · today';
  set({
    ...state,
    showing: { ...showing, expiresAt: Math.min(Date.now() + CODE_SECONDS * 1000, showing.validUntil ?? Infinity) },
    log: [{ id: `shown-${++sequence}`, icon: 'qr', title, what, meta, status: 'Shared' }, ...state.log],
  });
}

export function declineInPerson(to: string, what: string) {
  if (!state.proof) return;
  set({ ...state, log: [{ id: `declined-${++sequence}`, icon: 'qr', title: to, what, meta: 'Nothing shared · today', status: 'Declined' }, ...state.log] });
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
  if (!pass) return;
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
  const children = [...state.children, child];
  const ssa = state.files.ssa;
  set({
    ...state,
    childNew: true,
    children,
    files: ssa ? { ...state.files, ssa: { ...ssa, title: 'Earnings and family', updated: TODAY, fields: { ...ssa.fields, ...familyFields(children) } } } : state.files,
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
  set({ ...state, address: { current: pending, pending: null, version: state.address.version + 1 } });
}

function end(entries: LogEntry[], text: string): Ended {
  const ended = entries.map((e): LogEntry => ({ ...e, status: 'Ended', meta: e.receipt ? 'Updates ended today · Earlier copies remain' : `${e.meta.split(' · ')[0]} · ended today` }));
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

const AMERICA_NAMES: Record<AmericaAgency, string> = { irs: 'IRS', ssa: 'Social Security', va: 'VA', state: 'State Department' };
export const AMERICA_READS: Record<Exclude<AmericaTask, 'address'>, { agency: AmericaAgency; what: string }> = {
  refund: { agency: 'irs', what: 'Your 2025 refund status' },
  passport: { agency: 'state', what: 'Your passport book status' },
};

function activeAmerica() {
  const america = state.america;
  return america && state.log.some((e) => e.id === america.entry && e.status === 'Active') ? america : null;
}

/** America.gov signs in with Login.gov. It learns who the person is, and asks again before it goes to any agency. */
export function connectAmerica() {
  if (!state.proof) return;
  const entry: LogEntry = {
    id: 'america-' + ++sequence, title: 'America.gov', icon: 'building', status: 'Active',
    what: 'Verified name · asks you before each agency', meta: 'Today · until you end it',
  };
  set({ ...state, america: { entry: entry.id, always: [], pending: null, answered: {}, updated: [] }, log: [entry, ...state.log] });
}

/** America.gov while its access is still active in Activity, with the agencies it may still always ask. */
export function useAmerica() {
  const { america, log } = useWallet();
  if (!america || !log.some((e) => e.id === america.entry && e.status === 'Active')) return null;
  return { ...america, always: america.always.filter((a) => log.some((e) => e.id === a.entry && e.status === 'Active')).map((a) => a.agency) };
}

/** The assistant needs something. It waits in Login.gov until the person answers. */
export function askAmerica(task: AmericaTask) {
  const america = activeAmerica();
  if (america && !america.pending) set({ ...state, america: { ...america, pending: task } });
}

/** The person answered a request to read from an agency, once or for good. */
export function answerAmerica(task: AmericaTask, outcome: 'allowed' | 'declined', always = false) {
  const america = activeAmerica();
  if (!america || america.pending !== task) return;
  const answered = { ...america.answered, [task]: outcome };
  if (outcome === 'declined' || task === 'address') return set({ ...state, america: { ...america, pending: null, answered } });
  const { agency, what } = AMERICA_READS[task];
  const entry: LogEntry = {
    id: 'america-' + task + '-' + ++sequence, title: AMERICA_NAMES[agency] + ' for America.gov', icon: 'building',
    status: always ? 'Active' : 'Shared', what: always ? 'Answers the assistant whenever you ask' : what + ', once',
    meta: 'Today · you allowed it in Login.gov',
  };
  set({ ...state, log: [entry, ...state.log], america: { ...america, pending: null, answered, always: always ? [...america.always, { agency, entry: entry.id }] : america.always } });
}

/** America.gov changed the address at these agencies, after the person confirmed. Each one is its own line in Activity. */
export function americaUpdated(agencies: AmericaAgency[], address: string) {
  const america = activeAmerica();
  if (!america || america.pending !== 'address') return;
  const entries: LogEntry[] = agencies.map((a) => ({
    id: 'america-' + a + '-' + ++sequence, title: AMERICA_NAMES[a], icon: 'building', status: 'Shared',
    what: 'Mailing address changed to ' + address, meta: 'Today · asked by America.gov, sent from this phone',
  }));
  set({ ...state, america: { ...america, pending: null, answered: { ...america.answered, address: 'allowed' }, updated: [...america.updated, ...agencies] }, log: [...entries, ...state.log] });
}

/** Read outside React, for the sound and haptics helpers. */
export const settings = () => ({ sound: state.sound, haptics: state.haptics });

export function receiveNotice(notice: Notice) {
  if (state.notices.some((n) => n.id === notice.id)) return false;
  set({ ...state, notices: [notice, ...state.notices] });
  return true;
}

export function seeNotice(id: string) {
  if (!state.seen.includes(id)) set({ ...state, seen: [...state.seen, id] });
}

function changeNotice(id: string, change: Partial<Notice>) {
  set({ ...state, notices: state.notices.map((n) => (n.id === id ? { ...n, ...change } : n)) });
}

export function unlockNotice(id: string, body: Body, removed?: string) {
  changeNotice(id, { body, removed, acted: undefined, sealed: undefined });
}

export function failNotice(id: string) {
  changeNotice(id, { failed: true });
}

export function reportNotice(id: string, reported: Reason) {
  changeNotice(id, { reported });
}

export function setAlerts(change: (alerts: Alerts) => Alerts) {
  set({ ...state, alerts: change(state.alerts) });
}

export const alertsNow = () => state.alerts;
