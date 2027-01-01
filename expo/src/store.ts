// A tiny in-memory store so the prototype remembers what you do while it is open.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Linking } from 'react-native';

import { provideSettings } from './feel/settings';
import type { Format } from './records/export';
import type { Body } from './notify/directory';
import { defaultAlerts, seedNotices, type Alerts, type Notice, type Reason } from './notify/model';
import { notifyPhone, openApp, resetPhone, tellApp, tellService } from './apps/phone';
import { thisApp } from './apps/which';
import { scenario, scenarioFor, type Scenario, type ScenarioId } from './scenarios';
import { startThreads, type Thread } from './notify/threads';
import type { FormId } from './forms/forms';
import { activeShare, mailShares, origin, recordRequests, type Address, type Delivery, type RecordRequestId } from './records/routes';
import { familyFields, isEarnings, sampleFiles, TODAY, type AgencyFile, type Files, type RecordId } from './records/files';
import { CARDS, childCount, PERSONAS, PHONE_WALLETS, type Ask, type AskId, type CardDef, type CardId, type Child, type Copyable, type Delegate, type IncomeChange, type LogEntry, type PersonaId, type PhoneWallet } from './data';
import { incomeAnswer, limitText, program, returnStatus, type IncomeProof, type Outcome } from './proof/income';
import { askForIncome, receiveIncome } from './proof/income-link';
import { featuresIn, type Feature } from './features';
import { on } from './flags';
import { inWords, programFor, type Answer as SealedAnswer, type Fact, type Sealed } from './zk/sealed';
import { freshSignIn, type SignIn } from './proof/app-link';
import { returnSignIn } from './proof/simulator';
import { options, type Method } from './proof/options';
import { readReply, type Said } from './ask/irs';
import { UNLOCK } from './unlock';
import { NOTHING, type Hosted, type Posted } from './hosted/state';
import { prepare, readFragment, type Desk } from './verifier/bundle';
import { AGENCIES, type AgencyId } from './verifier/facts';
import { askBytes, askLink, readAsk, readBack, readReturn, type Ask as AgencyAsk } from './verifier/handoff';
import { agencyApp, NATIVE_ADDRESS } from './verifier/apps';
import { keepErrand, takeErrand } from './verifier/errand';
import { b64u, unb64u } from './online/b64';
import { program as programNamed } from './verifier/programs';
import type { Answer, Attribute, History, Request } from './verifier/questions';
import { sampleFor, sampleRecords } from './verifier/samples';

export type Ended = { text: string; undo: () => void };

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
  signed?: 'marriage' | 'federal';
  /** For a signed federal ID, the details of the credential that go in the code. */
  disclose?: string[];
};

export const CODE_SECONDS = 60;

export type Proof = 'utah' | 'license' | 'wallet' | 'itin' | 'treasury' | Method;

/** The other government apps on this phone that a person signs in to with America. */
export type SignInApp = 'irs' | 'va';

export type Session = {
  id: number;
  app: SignInApp;
  started: number;
  confirmation: 'verified' | 'pending' | 'confirmed';
  ended?: { at: number; reason: 'reported' | 'signout' | 'activity' };
};

/** A site a person can be signing in to somewhere else. The words on the screen are the app’s own. */
export type Site = 'irs';

/** A sign-in on a computer that asks this phone: where it is, until when, and what became of it. */
export type Approval = {
  id: string;
  site: Site;
  browser: string;
  near: string;
  until: number;
  /** `open` waits for the person. `sending` has their answer on its way to the service. The rest are over. */
  state: 'open' | 'sending' | 'approved' | 'stopped' | 'expired' | 'gone';
  /** The service said the code the phone read was not this request’s. */
  wrong?: boolean;
};

/** A session in a browser somewhere else. The app lists it and can end it. */
export type Elsewhere = {
  id: string;
  site: Site;
  browser: string;
  near: string;
  started: number;
  how: 'phone' | 'passkey';
  ended?: { at: number; reason: 'signout' | 'activity' };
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
  step: 'face' | 'retry' | 'review' | 'sending' | 'failed' | 'expired' | 'rejected' | 'different';
  request?: SignIn;
};

/** Who can ask America who a person is. The Trump Accounts app is Treasury’s, and its stand-in is drawn inside America. */
/** `utah` is the unemployment claim and `medicaid` the Medicaid application. Both are pages of the one Utah app. */
export type Sender = SignInApp | 'utah' | 'medicaid' | 'accounts';

type State = {
  /** What the start or the link turned on. See features.ts. */
  features: Feature[];
  federal: { level: 1 | 2; on: string; withdrawn: boolean } | null;
  /** What this app shows: its own first screen before anyone is signed in, or what it holds once they are. */
  surface: 'start' | 'accounts' | 'wallet' | 'review';
  /** The app that asked who this is. The sign-in pages name it as the partner. */
  sender: Sender | null;
  /** The sign-in that is under way, to answer. */
  asking: string | null;
  /** What Utah’s claim page sent for its own credential to be shown to: a challenge that is good for a few minutes. */
  desk: Desk | null;
  scenario: ScenarioId | null;
  handoff: Handoff | null;
  sessions: Session[];
  /** The sign-in the person is being asked about. */
  reviewing: number | null;
  /** The sign-in on a computer that is waiting for this phone, or was just answered. */
  approval: Approval | null;
  /** Sessions in browsers on other devices. */
  elsewhere: Elsewhere[];
  proof: Proof | 'preset' | null;
  /** An agency’s employee checked the passport and looked at the person, in place of a selfie. */
  inPerson: boolean;
  personaId: PersonaId;
  /** The cards in the wallet's pile, back to front: the last is the one that shows whole. It starts as the person's own order and changes when a card is moved. A new card goes in front. */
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
  income: IncomeProof | null;
  incoming: { request: Request; choices?: boolean[] } | null;
  facts: AgencyId[];
  received: Record<string, Attribute>;
  absent: AgencyId[];
  errand: Errand | null;
  /** An income amount the IRS app sealed. It backs the income card in place of a signed answer. */
  sealed: Sealed | null;
  /** Facts other agencies' apps sealed. They take no card in the pocket and are listed under Share. */
  sealedFacts: Partial<Record<Fact, Sealed>>;
  /** The question the wallet last answered from the sealed amount, and the code it answered with. */
  answered: { question: string; answer: string } | null;
  renewal: Renewal | null;
  /** A tax return the IRS is holding in this person’s name, and what they said about it. */
  returnFiled: { kind: 'mine' | 'stolen'; answer: 'yes' | 'no' | null; alert: boolean; unlocked: boolean } | null;
  /** Conversations with agencies, newest first. */
  threads: Thread[];
  /** A conversation whose banner has not been shown yet. */
  announcing: string | null;
  /** The forms sent, by id. */
  sent: Partial<Record<FormId, string>>;
  /** What agencies sent, newest first, and the ones the person has looked at. */
  notices: Notice[];
  seen: string[];
  alerts: Alerts;
  sound: boolean;
  haptics: boolean;
  /** Goes up by one to replay the wallet's opening. */
  opening: number;
  /** The person left the app for a while and has come back to it. Home says so. */
  back: boolean;
  /** What the person asked, as Home lists it: one entry for each conversation. Kept on this phone, for this visit. */
  chats: Chat[];
  /** A state's own form filled in here (src/hosted): what was sent and what came back. */
  hosted: Hosted;
  /** A form that is only a type (src/hosted/types.ts), opened here. */
  posted: Posted | null;
  /** The question about a refund that is out with the IRS app, and what the IRS app last said. Kept for this visit. */
  refundAsk: { asking: string | null; said: Said | null };
};

/** A conversation: what was asked in it, in order, and when it was last added to. The answers are worked out again when it is opened. */
export type Chat = { id: string; asked: string[]; at: number };

const DAY = 86400000;
/** Someone who has used the app before has a few conversations behind them. Someone new has none. */
function pastChats(personaId: PersonaId, now: number): Chat[] {
  const refund = PERSONAS[personaId].refund.amount !== '$0';
  return [
    ...(refund ? [{ id: 'past-refund', asked: ['Where is my refund?'], at: now - DAY - 3 * 3600000 }] : []),
    { id: 'past-benefits', asked: ['What benefits can I get?'], at: now - 3 * DAY },
    { id: 'past-records', asked: ['What does the government know about me?'], at: now - 6 * DAY },
  ];
}

/** What the app shows before anyone is signed in. */
const opener = (id: ScenarioId | null) => (id && scenario(id).opens) || 'start';

/** Where this person last signed in, for a wallet that was already in use. */
const SIGN_INS: Record<PersonaId, [title: string, on: string][]> = {
  jordan: [['VA.gov', 'Dec 9'], ['HealthCare.gov', 'Dec 2']],
  casey: [['Defense Travel System', 'Dec 8'], ['StudentAid.gov', 'Nov 20']],
  ana: [['IRS online account', 'Dec 7']],
  rosa: [['my Social Security', 'Dec 1']],
  maya: [['StudentAid.gov', 'Dec 4']],
};
const signedInTo = (id: PersonaId): LogEntry[] => SIGN_INS[id].map(([title, on], i) => ({
  id: `signed-in-${i}`, icon: 'id', title, what: 'Verified name and account identifier', meta: `${UNLOCK} · ${on}`, status: 'Shared',
}));

/** The share that let a preparer file. It is there from the start when the return that arrives is the person’s own. */
const PREPARER: LogEntry = { id: 'request-tax', request: 'tax', icon: 'calc', title: 'Tax preparer app', what: 'AGI, dependents', meta: 'IRS · ends Apr 15, 2027', status: 'Active' };

/**
 * America claims nothing by default (Sahil, 2026-12-29: “Remove all those Pays and Claims too. Simplifies MVP. can flag
 * off”). A child’s account that is still to be claimed is in the wallet only with `accountClaim` on. With it off the
 * child is in Family with no account, until Treasury’s own app adds one (finishVerification).
 */
const offered = (children: Child[], features: Feature[]) =>
  features.includes('accountClaim') || on('accountClaim') ? children : children.map(({ trump, ...child }) => (trump === 'claim' ? child : { ...child, trump }));

function fresh(personaId: PersonaId, keep?: State, proof: State['proof'] = 'preset'): State {
  const kept = keep && keep.personaId === personaId ? keep.scenario : null;
  const filed = proof === 'preset' && chosen.person === personaId && PERSONAS[personaId].returns ? chosen.filed : undefined;
  const features: Feature[] = [...new Set([...linked, ...(chosen.features ?? []), ...(arrivedNeed ? ['yourProofs' as const] : [])])];
  return {
    features,
    surface: proof ? 'wallet' : opener(kept),
    sender: null,
    asking: null,
    desk: null,
    scenario: kept,
    handoff: null,
    sessions: [],
    reviewing: null,
    approval: null,
    elsewhere: [],
    proof,
    inPerson: false,
    personaId,
    order: proof ? PERSONAS[personaId].cards.filter((id) => id !== chosen.without) : [],
    federal: proof && !chosen.without && PERSONAS[personaId].cards.some((id) => id === 'employee' || id === 'cac')
      ? { level: 2, on: 'December 10', withdrawn: chosen.card === 'revoked' }
      : null,
    children: proof ? offered(PERSONAS[personaId].children, features) : [],
    childNew: false,
    fresh: null,
    showing: null,
    address: { current: PERSONAS[personaId].identity.currentAddress, pending: null, version: 0 },
    files: sampleFiles(PERSONAS[personaId], sampleFor(kept) === 'between'),
    copies: {},
    sending: null,
    log: !proof ? [] : [...(filed === 'mine' ? [PREPARER] : []), ...PERSONAS[personaId].log, ...(proof === 'preset' ? signedInTo(personaId) : [])],
    threads: proof ? startThreads(personaId) : [],
    announcing: null,
    sent: {},
    income: null,
    incoming: null,
    facts: proof ? (chosen.person === personaId ? chosen.facts : undefined) ?? ['login', 'irs', 'va', 'ssa', 'dod'] : [],
    received: {},
    absent: [],
    errand: proof && (arrivedNeed || chosen.lands === '/need') && chosen.person === personaId ? { need: arrivedNeed ?? DEFAULT_NEED, ask: null, refused: null } : null,
    sealed: null,
    sealedFacts: {},
    answered: null,
    renewal: proof && PERSONAS[personaId].review
      ? { records: keep?.renewal?.records ?? chosen.records ?? 'agree', change: null, status: 'due', covered: [], snap: false, alert: proof === 'preset' && chosen.alert === true }
      : null,
    returnFiled: filed ? { kind: filed, answer: null, alert: true, unlocked: false } : null,
    notices: proof === 'preset' && chosen.id === 'notices' && !connected ? seedNotices(Date.now()) : [],
    seen: [],
    alerts: defaultAlerts(),
    sound: keep?.sound ?? true,
    haptics: keep?.haptics ?? true,
    opening: (keep?.opening ?? 0) + (keep ? 1 : 0),
    back: false,
    chats: proof === 'preset' ? pastChats(personaId, Date.now()) : [],
    refundAsk: { asking: null, said: null },
    hosted: NOTHING,
    posted: null,
  };
}

const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
export const arrivedProof = typeof location === 'undefined' ? null : readFragment(location.hash);
export const arrivedNeed = query?.get('need') ?? null;
const DEFAULT_NEED = '1.7.1.d.6_3p135_16';
const start = query?.get('authorization') ? 'api' : query?.get('start') ?? (arrivedProof ? 'desk' : arrivedNeed ? 'need' : null);
export const namedStart = start !== null || Boolean(process.env.EXPO_PUBLIC_START_AT);
const linked = featuresIn(query?.get('flags') ?? process.env.EXPO_PUBLIC_FLAGS);
const connected = query?.has('notify') ?? false;
let chosen = scenarioFor(start);
let sequence = 0;
let state: State = begin(chosen);
// Another app changed the person, so this one opens on the same person. There is no start with a name for that.
const person = query?.get('person');
if (person && Object.hasOwn(PERSONAS, person)) state = fresh(person as PersonaId, state, query?.get('proof') ? 'preset' : null);
let landing = chosen.app !== thisApp() ? null : arrivedNeed && chosen.verified ? '/need' : chosen.lands && chosen.id !== 'income' ? chosen.lands : null;

function begin(to: Scenario, keep?: State): State {
  chosen = to;
  return {
    ...fresh(to.person, keep, to.verified ? 'preset' : null), scenario: to.id, surface: to.verified ? 'wallet' : opener(to.id),
    files: sampleFiles(PERSONAS[to.person], sampleFor(to.id) === 'between'),
  };
}

export function chooseScenario(id: ScenarioId) {
  const to = scenario(id);
  const kept = state.renewal ? { ...state, renewal: null } : state;
  landing = to.lands ?? null;
  const here = to.app === thisApp();
  resetPhone({ start: id }, here);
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
      wallet.order.every((id) => Object.hasOwn(CARDS, id)) && wallet.order.includes('income') === !!(wallet.income?.attribute || wallet.sealed)) {
    state = { ...wallet, desk: null, reviewing: wallet.reviewing ?? null, approval: wallet.approval ?? null, elsewhere: wallet.elsewhere ?? [], features: wallet.features ?? [], sealedFacts: wallet.sealedFacts ?? {}, inPerson: wallet.inPerson ?? false, returnFiled: wallet.returnFiled ?? null, threads: wallet.threads ?? [], announcing: null, sent: wallet.sent ?? {}, refundAsk: { asking: null, said: wallet.refundAsk?.said ?? null } };
    sequence = saved.sequence;
    receipt = received?.result;
  } else if (received) {
    receipt = Promise.resolve('invalid');
  }
}

const ERRAND = 'login-sample-errand';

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
    what: income === 'declined' ? 'Nothing shared' : `2025 AGI ${limitText}? ` + incomeAnswer(income.attribute) + ' · ' + returnStatus(income.attribute),
    meta: income === 'declined' ? 'Today' : program.purpose + ' · on this device',
    status: income === 'declined' ? 'Declined' : 'Verified',
  };
  const log = [entry, ...state.log];
  if (income === 'declined') return set({ ...state, log });
  const held = state.order.includes('income');
  set({ ...state, income, sealed: null, answered: null, log, order: held ? state.order : [...state.order, 'income'], fresh: held ? state.fresh : 'income' });
}

const returnType = (status: Sealed['status']) => (status === 'joint' ? 'Joint return' : 'Single');

/** The sealed fact the wallet holds for a name, wherever it is kept. */
export const heldSealed = (wallet: Pick<State, 'sealed' | 'sealedFacts'>, fact: Fact) => (fact === 'agi' ? wallet.sealed : wallet.sealedFacts[fact]) ?? null;
const SEALERS: Record<Fact, [title: string, what: string]> = {
  agi: ['IRS income, sealed', 'AGI'],
  ssa_earnings: ['Social Security earnings, sealed', 'earnings'],
  va_rating: ['VA rating, sealed', 'rating'],
  medicare_b: ['Medicare Part B, sealed', 'enrollment'],
  medicaid_ut: ['Utah Medicaid, sealed', 'coverage'],
};

/** Puts a sealed fact in the wallet. A sealed income takes the income card's place. The rest are listed under Share. */
export function saveSealed(sealed: Sealed) {
  if (!state.proof) return;
  if (sealed.fact !== 'agi') {
    const [title, what] = SEALERS[sealed.fact];
    const entry: LogEntry = { id: 'sealed-' + ++sequence, title, icon: 'doc', what: `${sealed.year} ${what} · not shared`, meta: 'Signed by America · on this device', status: 'Verified' };
    set({ ...state, sealedFacts: { ...state.sealedFacts, [sealed.fact]: sealed }, answered: null, surface: 'wallet', log: [entry, ...state.log] });
    return;
  }
  const entry: LogEntry = {
    id: 'sealed-' + ++sequence, title: 'IRS income, sealed', icon: 'doc',
    what: `${sealed.year} AGI · ${returnType(sealed.status)} · amount not shared`,
    meta: 'Signed by America · on this device', status: 'Verified',
  };
  const held = state.order.includes('income');
  set({
    ...state, sealed, income: null, answered: null, surface: 'wallet', log: [entry, ...state.log],
    order: held ? state.order : [...state.order, 'income'], fresh: held ? state.fresh : 'income',
  });
}

/** One answer uses up one seal, so no two answers carry the same one. Activity keeps what was answered, never the amount. */
export function answerSealed(question: string, answer: string, told: Pick<SealedAnswer, 'under' | 'limit' | 'purpose' | 'fact' | 'year'>) {
  const sealed = heldSealed(state, told.fact);
  const program = programFor(told);
  if (!state.proof || !sealed?.seals.length || !program) return;
  const said = inWords(program, told.under).startsWith('Yes') ? 'Yes' : 'No';
  const entry: LogEntry = {
    id: 'answered-' + ++sequence, icon: 'qr', title: told.purpose,
    what: `${program.asked} ${said}` + (told.fact === 'agi' ? ` · ${returnType(sealed.status)}` : ''),
    meta: 'A code · today', status: 'Shared',
  };
  const used = { ...sealed, seals: sealed.seals.slice(1) };
  const kept = told.fact === 'agi' ? { sealed: used } : { sealedFacts: { ...state.sealedFacts, [told.fact]: used } };
  set({ ...state, ...kept, answered: { question, answer }, log: [entry, ...state.log] });
}

export function declineSealed(purpose: string) {
  if (!state.proof) return;
  set({ ...state, log: [{ id: 'answered-' + ++sequence, icon: 'qr', title: purpose, what: 'Nothing shared', meta: 'Today', status: 'Declined' }, ...state.log] });
}

export function clearAnswered() {
  if (state.answered) set({ ...state, answered: null });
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

export const featureNow = (feature: Feature) => state.features.includes(feature) || on(feature);
export const useFeature = (feature: Feature) => useWallet().features.includes(feature) || on(feature);

export function useFamily() {
  const { personaId, children, childNew } = useWallet();
  const person = PERSONAS[personaId];
  return { person, children, childNew, childAdded: children.includes(person.nextChild) };
}

export function usePersona() {
  return PERSONAS[useWallet().personaId];
}

export function receiveQuestions(request: Request) {
  if (!state.proof || state.incoming || state.personaId === request.asker) return false;
  set({ ...state, incoming: { request } });
  return true;
}

export function chooseAnswers(request: Request, choices: boolean[]) {
  if (state.incoming?.request === request) set({ ...state, incoming: { request, choices } });
}

export function clearQuestions(request: Request) {
  if (state.incoming?.request === request) set({ ...state, incoming: null });
}

export function recordCheck(role: History['role'], request: Request, result: Answer[] | 'declined') {
  const asked = role === 'asked';
  if (!state.proof || (asked ? request.asker !== state.personaId : state.incoming?.request !== request)) return;
  const { asker, questions, purpose } = request;
  const declined = result === 'declined';
  const answers = declined ? questions.map((question) => ({ question, result: null })) : result;
  const count = answers.filter((a) => a.result !== null).length;
  const title = asked ? 'You asked' : PERSONAS[asker].name + ' asked';
  const when = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const entry: LogEntry = {
    id: 'check-' + ++sequence, title, icon: 'person',
    what: declined ? 'No answers shared' : `${count} of ${questions.length} answered`,
    meta: `${purpose ?? 'Personal request'} · ${when}`,
    status: declined ? 'Declined' : asked ? 'Verified' : 'Shown',
    check: { role, asker, answers },
  };
  set({ ...state, log: [entry, ...state.log], incoming: asked ? state.incoming : null });
}

export function addFacts(agency: AgencyId, found: number) {
  if (!state.proof || state.facts.includes(agency)) return;
  const entry: LogEntry = {
    id: 'facts-' + agency, icon: 'doc', title: AGENCIES[agency].full,
    what: found ? `${found} facts added to your proofs` : 'No record found for you',
    meta: `Your wallet only · ${TODAY}`, status: 'Pulled',
  };
  set({ ...state, facts: [...state.facts, agency], log: [entry, ...state.log] });
}

export type Errand = { need: string; asked?: boolean; ask: AgencyAsk | null; refused: string | null };

/** `asked` is true when the list came from an answer on the Ask line and not from a code. */
export function beginErrand(need: string, asked = false) {
  if (state.proof) set({ ...state, errand: { need, asked, ask: null, refused: null } });
}

export function endErrand() {
  set({ ...state, errand: null });
}

export function askAgency(ask: AgencyAsk) {
  if (state.errand) set({ ...state, errand: { ...state.errand, ask, refused: null } });
}

export function leaveForAgency(ask: AgencyAsk) {
  const app = agencyApp(ask.agency);
  if (!app || !state.errand) return false;
  const record = JSON.stringify({ wallet: { ...state, errand: { ...state.errand, ask: null } }, sequence, ask: b64u(askBytes(ask)) });
  if (typeof document === 'undefined') {
    // A native build opens the agency's own app. The errand waits here and in a file, so the answer lands even if America was closed.
    askAgency(ask);
    keepErrand(record).then(() => Linking.openURL(askLink(app, ask))).catch(() => {
      takeErrand();
      if (state.errand?.ask === ask) {
        set({ ...state, errand: { ...state.errand, ask: null, refused: `The ${AGENCIES[ask.agency].name} app didn’t open. Nothing was sent.` } });
      }
    });
    return true;
  }
  try {
    sessionStorage.setItem(ERRAND, record);
    location.assign(askLink(app, ask));
    return true;
  } catch {
    return false;
  }
}

export function returnFromAgency(bytes: Uint8Array | null) {
  const errand = state.errand;
  if (!errand?.ask) return;
  const { ask } = errand;
  const name = AGENCIES[ask.agency].name;
  const back = bytes ? readReturn(bytes, ask) : { ok: false as const };
  const refused = !back.ok ? `That didn’t come from the ${name} app for this request. Nothing was added.`
    : back.status === 'refused' ? `The ${name} app couldn’t answer this request. Nothing was added.` : null;
  const received = back.ok && back.status === 'facts' ? { ...state.received, ...back.attributes } : state.received;
  const absent = back.ok && back.status === 'none' ? [...state.absent, ask.agency] : state.absent;
  set({ ...state, received, absent, errand: { ...errand, ask: null, refused } });
  if (back.ok && back.status === 'facts') addFacts(ask.agency, Object.keys(back.attributes).length);
  if (back.ok && back.status === 'none') addFacts(ask.agency, 0);
}

export function recordPrepared(program: string, office: string, answers: Answer[], link: boolean) {
  if (!state.proof) return;
  const when = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const entry: LogEntry = {
    id: 'check-' + ++sequence, title: program, icon: 'qr',
    what: link ? 'Proof sent as a link' : 'Proof shown as a code',
    meta: `${office} · ${when}`,
    status: link ? 'Shared' : 'Shown',
    check: { role: 'prepared', asker: state.personaId, answers },
  };
  set({ ...state, log: [entry, ...state.log] });
}

/** Starts this app over, and every other app on the phone with it. */
function startAgain(id: PersonaId, verified: boolean) {
  resetPhone({ person: id, ...(verified ? { proof: '1' } : {}) });
  set(fresh(id, state, verified ? 'preset' : null));
}

/** Switches to another sample person. Their wallet starts fresh. */
export function setPersona(id: PersonaId) {
  if (id === state.personaId) return;
  startAgain(id, !!state.proof);
}

/** Puts this person's wallet back the way it started. */
export function startOver() {
  startAgain(state.personaId, true);
}

export function startUnverified() {
  startAgain(state.personaId, false);
}

const PROVED: Record<Exclude<Proof, Method>, string> = {
  utah: 'Utah digital identity · signature checked',
  // A mobile driver’s license a state’s DMV signed, shared from the phone’s wallet.
  license: 'Mobile driver’s license · DMV’s signature checked',
  // An ID the phone’s wallet made from a passport. The wallet read the chip and matched a face when it was made.
  wallet: 'Passport ID in your phone’s wallet · signature checked',
  itin: 'Passport chip, face, taxpayer ID on record',
  treasury: 'Trump Accounts ID check · Treasury’s signature checked',
};

/** This person’s identity is checked, and a passkey is saved for next time. The wallet opens with what agencies hold for them. */
export function finishVerification(proof: Proof, inPerson = false) {
  if (state.proof || (proof === 'utah' && state.personaId !== 'jordan')) return;
  if (proof === 'license' && PERSONAS[state.personaId].walletId !== 'license') return;
  const { sender, asking, desk } = state;
  if (proof === 'treasury' && sender !== 'accounts') return;
  const wallet = fresh(state.personaId, state, proof);
  // Someone who came from the Trump Accounts app was adding an account there, so it comes with them however they verified.
  // That account was claimed in Treasury’s app, so it is here whether or not claiming from the wallet is turned on.
  const pushed = sender === 'accounts' ? PERSONAS[state.personaId].children : null;
  const child = pushed?.find((c) => c.trump === 'claim');
  const account: LogEntry[] = child ? [{
    id: 'pushed', request: 'claim', icon: 'bank', title: 'Trump Accounts', status: 'Shared',
    what: `${child.first}’s account, claimed there and added here`, meta: 'Treasury to America · today',
  }] : [];
  set({
    ...wallet, ...(child && pushed ? { children: pushed } : {}), sender, asking, desk, inPerson,
    // A passport shown for a Medicaid application says nothing about a taxpayer ID, so that card is not added with it.
    ...(sender === 'medicaid' && proof === 'passport' ? { order: wallet.order.filter((id) => id !== 'itin') } : {}),
    log: [...account, {
      id: 'proof', icon: 'id', title: 'Identity verified', status: 'Verified',
      what: inPerson ? 'Passport chip, and an employee’s look at you, in person' : proof === 'utah' || proof === 'license' || proof === 'wallet' || proof === 'itin' || proof === 'treasury' ? PROVED[proof] : options[proof].title, meta: inPerson ? 'Utah Workforce Services · today' : 'America · IAL2 · today',
    }, {
      id: 'passkey', icon: 'id', title: 'Passkey saved', status: 'Confirmed',
      what: `Next time, sign in with ${UNLOCK}`, meta: 'This phone · today',
    }, ...wallet.log],
  });
}

/** Where an answer goes. The Trump Accounts stand-in is drawn inside this app, so there is no other app to open for it. */
const PARTNERS: Record<Sender | Site, { app: SignInApp | 'utah' | null; title: string }> = {
  irs: { app: 'irs', title: 'IRS online account' },
  va: { app: 'va', title: 'VA health and benefits' },
  utah: { app: 'utah', title: 'Utah Workforce Services' },
  medicaid: { app: 'utah', title: 'Utah Medicaid application' },
  accounts: { app: null, title: 'Trump Accounts' },
};

/** Answers the app that asked, and goes back to it. Nothing but the name and an identifier for that app is sent. */
export function handBack() {
  const { sender, asking, proof } = state;
  if (!sender || !asking || !proof) return;
  const partner = PARTNERS[sender];
  if (!partner.app) return set({ ...state, surface: 'wallet', sender: null, asking: null, handoff: null });
  if (sender === 'utah') return answerUtah(asking);
  // An application gets more than a name, so the person sees the list and agrees to it first (medicaid-share.tsx).
  if (sender === 'medicaid') return;
  const session = newSession(sender as SignInApp, state.handoff ? 'pending' : 'verified');
  const entry: LogEntry = {
    id: 'sign-in-' + ++sequence, icon: 'id', title: partner.title, status: 'Shared',
    what: 'Verified name and account identifier', meta: `Signed in with ${UNLOCK} · today`,
  };
  set({
    ...state, surface: 'wallet', sender: null, asking: null, handoff: null,
    sessions: [session, ...state.sessions.map((s) => s.ended || s.app !== session.app ? s : { ...s, ended: { at: Date.now(), reason: 'signout' as const } })],
    log: [entry, ...state.log],
  });
  if (session.confirmation === 'pending') askAbout(session);
  openApp(partner.app, 'signed-in', { state: asking, name: PERSONAS[state.personaId].name, session: String(session.id) });
}

/**
 * Utah's claim page asked who is filing. It gets the name and Utah's own credential, shown to the challenge that page
 * made: a proof that Utah signed this person's endorsement, and nothing that is in it. Utah checks its own signature
 * on the page, so neither this app nor Utah's program is asked. The credential is in the phone's wallet however the
 * person was verified here. Without it, only the name goes, and the page says what else can be done.
 */
function answerUtah(asking: string) {
  const { personaId, desk, facts } = state;
  let proof = '';
  if (desk && facts.includes('utah')) {
    try {
      proof = b64u(prepare(sampleRecords(personaId, sampleFor(state.scenario)), { program: programNamed('unemployment')!, route: 0, office: desk.office, link: false, desk }));
    } catch {}
  }
  const entry: LogEntry = {
    id: 'claim-' + ++sequence, icon: 'id', title: PARTNERS.utah.title, status: 'Shared',
    what: proof ? 'Name and State-Endorsed Digital Identity' : 'Verified name', meta: `Unemployment claim · checked with ${UNLOCK} · today`,
  };
  set({ ...state, surface: 'wallet', sender: null, asking: null, desk: null, handoff: null, log: [entry, ...state.log] });
  openApp('utah', 'verified', { state: asking, name: PERSONAS[personaId].name, ...(proof ? { proof } : {}) });
}

/** What a Medicaid application can be given: the verified details, and one number more if the person adds it. */
export type Applied = 'name' | 'born' | 'passport' | 'i94';

/**
 * The person agreed to share with their Medicaid application. The link carries which details were shared and the name,
 * never the rest of the record. Immigration status is not among them: this app does not ask for it, check it or keep it.
 */
export function answerMedicaid(i94: boolean) {
  const { sender, asking, proof, personaId, inPerson } = state;
  if (sender !== 'medicaid' || !asking || !proof) return;
  const got: Applied[] = ['name', 'born', ...(readPassport(proof) ? ['passport' as const, ...(i94 ? ['i94' as const] : [])] : [])];
  const entry: LogEntry = {
    id: 'medicaid-' + ++sequence, icon: 'id', title: PARTNERS.medicaid.title, status: 'Shared',
    what: got.includes('passport') ? `Name, birth date, passport number${i94 ? ', I-94 number' : ''}` : 'Name and birth date',
    meta: `Utah Workforce Services · one time · checked with ${UNLOCK} · today`,
  };
  set({ ...state, surface: 'wallet', sender: null, asking: null, desk: null, handoff: null, log: [entry, ...state.log] });
  openApp('utah', 'applied', { state: asking, name: PERSONAS[personaId].name, got: got.join(), ...(inPerson ? { way: 'in-person' } : {}) });
}

export const postedNow = () => state.posted;
/** Keeps a form an agency published as a type, and puts what was sent in Activity. */
export function setPosted(posted: Posted, shared?: Pick<LogEntry, 'title' | 'what' | 'meta'>) {
  const log: LogEntry[] = shared ? [{ ...shared, id: 'posted-' + ++sequence, icon: 'id', status: 'Shared' }, ...state.log] : state.log;
  set({ ...state, posted, log });
}

export const hostedNow = () => state.hosted;
/** Keeps what a hosted form has done, and puts a new share in Activity. */
export function setHosted(hosted: Hosted, shared?: Pick<LogEntry, 'title' | 'what' | 'meta'>) {
  const log: LogEntry[] = shared ? [{ ...shared, id: 'hosted-' + ++sequence, icon: 'id', status: 'Shared' }, ...state.log] : state.log;
  set({ ...state, hosted, log });
}

/** Whether this person was verified from a passport’s chip, so there is a verified passport number to share. */
export const readPassport = (proof: State['proof']) => proof === 'passport' || proof === 'itin';

/** Whether America is waiting for a yes to share with a Medicaid application. */
export const sharesWithMedicaid = () => state.sender === 'medicaid' && !!state.proof;

/** A moment after a sign-in that nobody looked at closely, the phone asks whether it was them. */
function askAbout({ id, app }: Session) {
  setTimeout(() => {
    if (state.sessions.some((s) => s.id === id && !s.ended && s.confirmation === 'pending')) notifyPhone(`Signed in to ${app === 'va' ? 'the VA' : 'IRS'} just now. Was this you?`, 'review', { session: String(id) });
  }, 1400);
}

/** Login with America: another app asks who this is. The first time that starts an ID check. After that it is Face ID alone. */
export function askedToSignIn(sender: Sender, asking: string, desk: Desk | null = null) {
  if (state.handoff?.step === 'sending') return;
  // The Medicaid application's own page asks for the look, after the person has read what is shared.
  if (state.proof) set({ ...state, surface: 'wallet', sender, asking, desk, handoff: sender === 'medicaid' ? null : { step: 'face' } });
  else set({ ...state, surface: 'start', sender, asking, desk, handoff: null });
}

export function useCard(id: CardId): CardDef {
  const { children, personaId, renewal, sealed } = useWallet();
  const card = CARDS[id];
  if (id === 'license') return { ...card, issuer: PERSONAS[personaId].license.issuer };
  if (id === 'family') return { ...card, issuer: childCount(children.length) };
  if (id === 'income') return { ...card, issuer: sealed ? `IRS · ${sealed.year} AGI, sealed` : 'IRS · 2025 AGI' };
  if (id === 'medicaid') return { ...card, issuer: renewal?.status === 'renewed' ? 'DWS · Renewed' : 'DWS · In review' };
  return card;
}

/** Remembers where the cards sit after one has been moved. */
export function setOrder(order: CardId[]) {
  // A card that was not named keeps a place behind the rest: the Family card of someone whose children have no account.
  const next = [...state.order.filter((id) => !order.includes(id)), ...order];
  if (next.join() !== state.order.join()) set({ ...state, order: next });
}

export function replayOpening() {
  set({ ...state, opening: state.opening + 1 });
}

/** Adds a question to a conversation, or starts one with it, and puts that conversation first on Home. */
export function keepChat(id: string, question: string) {
  const had = state.chats.find((chat) => chat.id === id);
  const chat = { id, asked: [...(had?.asked ?? []), question], at: Date.now() };
  set({ ...state, chats: [chat, ...state.chats.filter((other) => other.id !== id)] });
}

/**
 * America asks the IRS app where the refund is (src/ask/irs.ts). It cannot see into the IRS account itself, so the
 * phone switches to the IRS app, which asks the person. The state goes out with the question and has to come back.
 */
export function askIrsForRefund() {
  if (!state.proof) return;
  const asking = newAsking();
  set({ ...state, refundAsk: { ...state.refundAsk, asking } });
  openApp('irs', 'refund-status', { state: asking });
}

/**
 * The IRS app answered, or the person said no there. Either goes into Activity: it is the IRS telling this app
 * something, once. A reply to a question this app did not ask is nothing.
 */
export function irsReplied(params: Record<string, string>) {
  const said = readReply(state.refundAsk.asking, params);
  if (!said || !state.proof) return;
  const entry: LogEntry = {
    id: `irs-refund-${++sequence}`, icon: 'calc', title: 'IRS refund status',
    what: said === 'declined' ? 'Nothing shared' : 'Where your 2025 refund is',
    meta: said === 'declined' ? 'Today' : 'IRS app to this app · one time · today',
    status: said === 'declined' ? 'Declined' : 'Shared',
  };
  set({ ...state, refundAsk: { asking: null, said }, log: [entry, ...state.log] });
}

/** Someone who is signed in left the app for a while and has come back. */
export function cameBack() {
  if (state.proof && !state.back) set({ ...state, back: true });
}

export function setSound(sound: boolean) {
  set({ ...state, sound });
}

export function setHaptics(haptics: boolean) {
  set({ ...state, haptics });
}

function newSession(app: SignInApp, confirmation: Session['confirmation']): Session {
  return { id: ++sequence, app, started: Date.now(), confirmation };
}

/** The Trump Accounts stand-in asks America to add the account claimed there. It is drawn in this app, so it asks here. */
export function addFromAccounts() {
  if (!state.proof && state.surface === 'accounts') askedToSignIn('accounts', newAsking());
}

/** Opened by another app’s link, so it goes straight to what the link asks for. */
export const opensOnLink = query?.has('link') ?? false;

/** Ties an answer to the request that asked for it. */
export const newAsking = () => b64u(crypto.getRandomValues(new Uint8Array(12)));

export function beginAppSignIn(request: SignIn | undefined, initial: boolean) {
  if (state.handoff?.step === 'sending' || (!request && state.handoff)) return;
  if (!request) return set({ ...state, handoff: { step: 'rejected' } });
  const first = state.scenario === 'first' && !state.proof;
  const wallet = initial || first ? begin(scenario('verified'), state) : state;
  const eligible = wallet.proof && wallet.personaId === 'jordan';
  // Straight to Face ID: the person has just chosen Login with America in the IRS app, so the wallet skips its splash.
  set({ ...wallet, sender: 'irs', handoff: { step: eligible ? 'face' : 'different', request } });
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
  if (current.step === 'retry') return changeHandoff(current, 'face');
  if (current.step !== 'face') return;
  if (current.request) return changeHandoff(current, 'review');
  handBack();
}

export async function finishHandoff(current: Handoff, confirm = false) {
  if (current !== state.handoff || current.step === 'sending') return;
  const { request } = current;
  if (!request) return cancelSignIn();
  if (current.step === 'expired' || current.step === 'failed') {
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
        what: 'Verified name and account identifier', meta: `Today · signed in with ${UNLOCK}`,
      };
      set({ ...state, handoff: null, log: [entry, ...state.log] });
    } else changeHandoff(sending, null);
  } catch {
    changeHandoff(sending, freshSignIn(request) ? 'failed' : 'expired');
  }
}

/** Back to the app that asked, with nothing sent. */
export function cancelSignIn() {
  const { sender, asking } = state;
  if (!sender || !asking) return;
  const { app } = PARTNERS[sender];
  set({ ...state, sender: null, asking: null, desk: null, handoff: null, surface: state.proof ? 'wallet' : app ? 'start' : 'accounts' });
  if (app) openApp(app, sender === 'medicaid' ? 'applied' : app === 'utah' ? 'verified' : 'signed-in', { state: asking, cancelled: '1' });
}

/** Which app asked, for the words and the partner mark on the sign-in pages. */
export function useSender() {
  return useWallet().sender;
}

export const isSignedIn = () => !!state.proof;
export const personaNow = () => state.personaId;
export const senderNow = () => state.sender;

export function goToWallet() {
  if (state.proof) set({ ...state, surface: 'wallet' });
}

export function reviewSession(id: number) {
  const session = state.sessions.find((s) => s.id === id);
  if (!session || session.ended) return;
  set({ ...state, reviewing: id, surface: session.confirmation === 'pending' ? 'review' : 'wallet' });
}

export function confirmSession(id: number) {
  const session = state.sessions.find((s) => s.id === id);
  if (!session || session.ended || state.surface !== 'review') return;
  set({ ...state, surface: 'wallet', reviewing: null, sessions: state.sessions.map((s) => (s === session ? { ...s, confirmation: 'confirmed' } : s)) });
}

/** `from` is the app that says so, which can end only its own. */
export function endSession(id: number, reason: NonNullable<Session['ended']>['reason'], from?: SignInApp) {
  const session = state.sessions.find((s) => s.id === id);
  if (!session || session.ended || (from && session.app !== from)) return;
  const ended = { at: Date.now(), reason };
  set({ ...state, surface: 'wallet', reviewing: null, sessions: state.sessions.map((s) => (s === session ? { ...s, ended } : s)) });
  // The other app ended it when the person signed out there. Otherwise this app ends it, and tells the other.
  if (reason !== 'signout') tellApp(session.app, 'signed-out', { session: String(id), reason });
}

/** The service says someone is signing in on a computer with this account. The newest request is the one to answer. */
export function askedElsewhere(asked: Pick<Approval, 'id' | 'site' | 'browser' | 'near' | 'until'>) {
  if (!state.proof || !state.features.includes('computerSignIn')) return;
  set({ ...state, approval: { ...asked, state: 'open' } });
}

/**
 * The person’s answer goes to the service. A yes carries the secret the phone read off the computer’s screen,
 * which is what ties it to that screen. A no carries nothing.
 */
export function answerElsewhere(id: string, secret: string | null) {
  const { approval } = state;
  if (approval?.id !== id || approval.state !== 'open') return;
  set({ ...state, approval: { id, site: approval.site, browser: approval.browser, near: approval.near, until: approval.until, state: 'sending' } });
  tellService(secret === null ? 'deny' : 'approve', secret === null ? { request: id } : { request: id, secret });
}

/** What the service said back. Only the request on the screen is settled, and a yes or a no only after the phone sent one. */
export function settleElsewhere(id: string, outcome: 'approved' | 'stopped' | 'expired' | 'gone' | 'code', session?: string) {
  const { approval } = state;
  if (approval?.id !== id || (approval.state !== 'open' && approval.state !== 'sending')) return;
  const answered = outcome === 'approved' || outcome === 'stopped' || outcome === 'code';
  if (answered && approval.state !== 'sending') return;
  if (outcome === 'code') return set({ ...state, approval: { ...approval, state: 'open', wrong: true } });
  if (outcome === 'approved' && !session) return;
  const about = { id: 'sign-in-' + ++sequence, icon: 'id' as const, title: PARTNERS[approval.site].title };
  const log: LogEntry[] = outcome === 'approved' ? [{ ...about, status: 'Shared', what: 'Verified name and account identifier', meta: `${approval.browser} · approved on this phone` }]
    : outcome === 'stopped' ? [{ ...about, status: 'Stopped', what: 'You said it wasn’t you. Nothing shared', meta: `${approval.browser} · near ${approval.near}` }]
    : [];
  set({
    ...state, approval: { ...approval, state: outcome },
    elsewhere: outcome === 'approved' && session ? [{ id: session, site: approval.site, browser: approval.browser, near: approval.near, started: Date.now(), how: 'phone' }, ...state.elsewhere] : state.elsewhere,
    log: [...log, ...state.log],
  });
}

/** The request that is waiting for an answer, by name. */
export const waitingElsewhere = () => (state.approval?.state === 'open' ? state.approval.id : null);

/** The phone’s own clock says the request is over, whether or not the service has said so yet. */
export function expireElsewhere(id: string) {
  if (state.approval?.id === id && state.approval.state === 'open' && Date.now() >= state.approval.until) settleElsewhere(id, 'expired');
}

/** The person has read how the request ended, so it leaves the screen. One still waiting stays. */
export function doneElsewhere() {
  const { approval } = state;
  if (approval && approval.state !== 'open' && approval.state !== 'sending') set({ ...state, approval: null });
}

/** A sign-in with the passkey on a computer is listed here too, so it can be ended from the phone. */
export function signedInElsewhere(session: Pick<Elsewhere, 'id' | 'site' | 'browser' | 'near'>) {
  if (!state.proof || !state.features.includes('computerSignIn') || state.elsewhere.some((s) => s.id === session.id)) return;
  set({ ...state, elsewhere: [{ ...session, started: Date.now(), how: 'passkey' }, ...state.elsewhere] });
}

/** Ends one session in a browser somewhere else. Only the one that was named. */
export function endElsewhere(id: string, reason: NonNullable<Elsewhere['ended']>['reason']) {
  if (!state.elsewhere.some((s) => s.id === id && !s.ended)) return;
  const ended = { at: Date.now(), reason };
  set({ ...state, elsewhere: state.elsewhere.map((s) => (s.id === id ? { ...s, ended } : s)) });
  // The person signed out on the computer, and the service said so. Otherwise this app ends it, and tells the service.
  if (reason === 'activity') tellService('end', { session: id });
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

export function useReview() {
  const { renewal, personaId } = useWallet();
  const review = PERSONAS[personaId].review;
  return renewal && review ? { renewal, review } : null;
}

export function dismissReviewAlert() {
  if (state.renewal?.alert) set({ ...state, renewal: { ...state.renewal, alert: false } });
}

export const RETURN_NOTICE = { agency: 'irs', category: 'security', title: 'A return was filed in your name. Was this you?' } as const;

/**
 * The return being held, and which of its facts disagree with what this wallet already has: who it shares records
 * with and who its marriage record names. It holds no bank account, so the account on a return is not compared.
 */
export function useReturn() {
  const { returnFiled, personaId, log } = useWallet();
  const { returns, marriage } = PERSONAS[personaId];
  if (!returnFiled || !returns) return null;
  const filed = returns[returnFiled.kind];
  const shares = log.filter((e) => e.title === filed.through);
  return {
    ...returnFiled,
    filed,
    caseNumber: returns.caseNumber,
    spouse: marriage?.spouse,
    /** The sender had this person’s records, but the person has since ended that. */
    ended: shares.some((e) => e.status === 'Ended') && !shares.some((e) => e.status === 'Active'),
    differs: {
      through: !shares.some((e) => e.status === 'Active'),
      status: !!marriage && filed.jointly !== marriage.spouse,
    },
  };
}

export type ArrivedReturn = NonNullable<ReturnType<typeof useReturn>>;

export function dismissReturnAlert() {
  if (state.returnFiled?.alert) set({ ...state, returnFiled: { ...state.returnFiled, alert: false } });
}

/** The face check opens the question. Leaving it closes it again, so the next look needs another. */
export function sealReturn(unlocked: boolean) {
  if (state.returnFiled) set({ ...state, returnFiled: { ...state.returnFiled, unlocked } });
}

const RETURN = { icon: 'calc', title: 'IRS · 2026 tax return' } as const;

export function confirmReturn() {
  const { returnFiled } = state;
  if (!returnFiled || returnFiled.answer) return;
  set({
    ...state,
    returnFiled: { ...returnFiled, answer: 'yes', alert: false },
    log: [{ ...RETURN, id: `return-${++sequence}`, what: 'You said you filed it', meta: 'IRS · today', status: 'Confirmed' }, ...state.log],
  });
}

/** A no can follow a yes. Nothing follows a no: the return stays stopped. */
export function stopReturn() {
  const { returnFiled } = state;
  if (!returnFiled || returnFiled.answer === 'no') return;
  set({
    ...state,
    returnFiled: { ...returnFiled, answer: 'no', alert: false },
    log: [{ ...RETURN, id: `return-${++sequence}`, what: 'You said it wasn’t you', meta: 'Return stopped · case opened today', status: 'Stopped' }, ...state.log],
  });
}

export function reportChange(change: IncomeChange | null) {
  const { renewal } = state;
  if (!renewal || renewal.status === 'renewed' || renewal.status === 'follow') return;
  set({ ...state, renewal: { ...renewal, change } });
}

export function startReview(differ: boolean) {
  const next = fresh(state.personaId, state);
  const returnFiled = next.returnFiled && { ...next.returnFiled, alert: false };
  if (next.renewal) set({ ...next, returnFiled, renewal: { ...next.renewal, records: differ ? 'differ' : 'agree', alert: true } });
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
  const { log, personaId, features } = useWallet();
  // Treasury’s question about a child’s account is part of claiming one from the wallet, which is off unless turned on.
  const claiming = features.includes('accountClaim') || on('accountClaim');
  return PERSONAS[personaId].asks.filter((ask) => (ask.id !== 'claim' || claiming) && !log.some((e) => e.request === ask.id));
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

export function useFederal() {
  const { federal, scenario: id, personaId } = useWallet();
  const start = id ? scenario(id) : null;
  const kind: 'piv' | 'cac' = PERSONAS[personaId].cards.includes('cac') ? 'cac' : 'piv';
  return { federal, kind, card: start?.card };
}

export function logCardRead(kind: 'piv' | 'cac', outcome: 'Verified' | 'Refused', what: string) {
  if (!state.proof) return;
  set({ ...state, log: [{ id: `card-read-${++sequence}`, icon: 'doc', title: kind === 'cac' ? 'Common Access Card read' : 'PIV card read', what, meta: 'On this phone · today', status: outcome }, ...state.log] });
}

/** Puts the credential made from a PIV card or a CAC in the pocket. The level says whether the card took its PIN. */
export function addFederal(kind: 'piv' | 'cac', level: 1 | 2) {
  const id = kind === 'cac' ? 'cac' : 'employee';
  if (!state.proof || state.order.includes(id)) return;
  set({
    ...state,
    order: [...state.order, id],
    fresh: id,
    federal: { level, on: 'today', withdrawn: false },
    log: [{ id: `federal-${++sequence}`, icon: 'building', title: 'America', what: `${CARDS[id].title} card issued · ${level === 2 ? 'card and PIN' : 'card only'}`, meta: 'From your card · today', status: 'Verified' }, ...state.log],
  });
}

export function withdrawFederal() {
  if (state.federal && !state.federal.withdrawn) set({ ...state, federal: { ...state.federal, withdrawn: true } });
}

export function removeFederal() {
  const id = state.order.includes('cac') ? 'cac' : 'employee';
  if (!state.federal) return;
  set({
    ...state,
    order: state.order.filter((c) => c !== id),
    federal: null,
    log: [{ id: `federal-removed-${++sequence}`, icon: 'building', title: 'America', what: `${CARDS[id].title} card removed`, meta: 'The card was revoked · today', status: 'Ended' }, ...state.log],
  });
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

/** Read outside React, for the sound and haptics helpers. */
export const settings = () => ({ sound: state.sound, haptics: state.haptics });
provideSettings(settings);

export function receiveNotice(notice: Notice) {
  if (state.notices.some((n) => n.id === notice.id)) return false;
  set({ ...state, notices: [notice, ...state.notices] });
  return true;
}

export function seeNotice(id: string) {
  if (!state.seen.includes(id)) set({ ...state, seen: [...state.seen, id] });
}

/** Raises the banner for a conversation that has just begun. The second call, with nothing, puts it away. */
export function announce(id: string | null) {
  if (id !== state.announcing && (!id || state.threads.some((t) => t.id === id && !t.read))) set({ ...state, announcing: id });
}

export function readThread(id: string) {
  if (state.threads.some((t) => t.id === id && !t.read)) set({ ...state, threads: state.threads.map((t) => (t.id === id ? { ...t, read: true } : t)) });
}

/** Sends the reply that was picked. The agency’s answer comes with it, because no agency is on the other end. */
export function replyTo(id: string, choice: number) {
  const thread = state.threads.find((t) => t.id === id);
  const reply = thread?.choices?.[choice];
  if (!thread || !reply) return;
  const next: Thread = { ...thread, read: true, at: Date.now(), choices: undefined, messages: [...thread.messages, { from: 'you', text: reply.label }, { from: 'agency', text: reply.answer }] };
  set({ ...state, threads: [next, ...state.threads.filter((t) => t.id !== id)] });
}

/** A signed form goes to its agency. Activity keeps which facts went, and the agency answers in the Inbox. */
export function sendForm(form: { id: FormId; name: string; agency: string }, facts: string[], thread: Thread) {
  if (!state.proof || state.sent[form.id]) return;
  set({
    ...state,
    sent: { ...state.sent, [form.id]: TODAY },
    threads: [thread, ...state.threads],
    log: [{ id: `form-${++sequence}`, icon: 'doc', title: form.agency, what: `${form.name} · ${facts.join(', ')}`, meta: `Signed with ${UNLOCK} · one time, today`, status: 'Shared' }, ...state.log],
  });
}

function changeNotice(id: string, change: Partial<Notice>) {
  set({ ...state, notices: state.notices.map((n) => (n.id === id ? { ...n, ...change } : n)) });
}

export function unlockNotice(id: string, body: Body, removed?: string) {
  const sealed = state.notices.find((n) => n.id === id)?.sealed;
  changeNotice(id, { body, removed, acted: undefined, sealed: undefined, answerAs: sealed ? { recipient: sealed.recipient, device: sealed.device } : undefined });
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
export const noticesNow = () => state.notices;

/** Puts back the errand America kept when it left for an agency's app. */
function restoreErrand(record: string) {
  const saved: { wallet: State; sequence: number; ask: string } = JSON.parse(record);
  const ask = readAsk(unb64u(saved.ask));
  const wallet = saved.wallet;
  if (!ask || !Number.isSafeInteger(saved.sequence) || wallet?.surface !== 'wallet' || !wallet.proof || !wallet.errand ||
      !Object.hasOwn(PERSONAS, wallet.personaId) || !Array.isArray(wallet.facts) || !Array.isArray(wallet.log)) return false;
  chosen = scenarioFor(wallet.scenario);
  state = { ...wallet, errand: { ...wallet.errand, ask, refused: null } };
  sequence = saved.sequence;
  return true;
}

function resumeErrand() {
  if (typeof location !== 'undefined' && typeof sessionStorage !== 'undefined') {
    try {
      const record = sessionStorage.getItem(ERRAND);
      const back = readBack(location.hash);
      if (record && back) {
        sessionStorage.removeItem(ERRAND);
        history.replaceState(history.state, '', location.pathname + location.search);
        if (restoreErrand(record)) {
          returnFromAgency(back);
          landing = '/checklist';
          return true;
        }
      }
    } catch {}
  }
  return false;
}

export const resumingErrand = resumeErrand();

/**
 * A link to America's native address (`NATIVE_ADDRESS`): an agency app's answer in `#back=`, or a code
 * another app passed on in `?need=`. Returns where to go, or undefined for a link that is not one of these.
 */
export function arriveAtChecklist(path: string, initial: boolean): string | null | undefined {
  if (!path.startsWith(NATIVE_ADDRESS)) return undefined;
  const rest = path.slice(NATIVE_ADDRESS.length);
  if (rest.startsWith('#')) {
    const kept = takeErrand();
    try {
      if (!state.errand?.ask && kept) restoreErrand(kept);
    } catch {}
    returnFromAgency(readBack(rest));
    if (!initial) return null;
    landing = state.errand ? '/checklist' : null;
    return '/';
  }
  const need = /^\?need=([0-9A-Za-z._-]{1,300})$/.exec(rest)?.[1];
  if (need && state.proof) {
    beginErrand(need);
    if (!initial) return '/need';
    landing = '/need';
  }
  return initial ? '/' : null;
}
