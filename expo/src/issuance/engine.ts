import { cardNumber, createWallet, IssuanceError, trustFrom, type Held, type IssuerPage, type PresentationRequest, type ReadOffer, type Session, type Step, type Transport, type TrustDocument } from './kit/wallet.mjs';
import { markIssued, receiveIssued, recordProofing, type IssuedId } from '../store';

export type Source = 'ca' | 'login' | 'ut';
export type { IssuerPage, PresentationRequest, ReadOffer, Step };

export const SOURCES: Record<Source, { tenant: Source; configuration: string; card: IssuedId; title: string; issuer: string; standIn: string }> = {
  ca: { tenant: 'ca', configuration: 'id_card', card: 'calid', title: 'California ID card', issuer: 'California DMV', standIn: 'a stand-in for California DMV' },
  login: { tenant: 'login', configuration: 'verified_person', card: 'person', title: 'Verified person', issuer: 'Login.gov', standIn: 'a stand-in for Login.gov' },
  ut: { tenant: 'ut', configuration: 'state_identity', card: 'sedi', title: 'Utah digital identity', issuer: 'State of Utah', standIn: 'a stand-in for Utah’s program' },
};

export const isSource = (value: unknown): value is Source => value === 'ca' || value === 'login' || value === 'ut';

const LOCAL = 'https://issuer.login-wallet-concept.example';

const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const asked = query?.get('issuer')?.replace(/\/+$/, '') ?? null;
/** The address of a running reference issuer, when the page was opened with one. Otherwise the same code runs here. */
export const remote = asked && /^https?:\/\//.test(asked) ? asked : null;

type Wallet = Awaited<ReturnType<typeof createWallet>>;
type Ready = { wallet: Wallet; origin: string; transport: Transport };

let ready: Promise<Ready> | null = null;
let listener: ((step: Step) => void) | null = null;
const held = new Map<IssuedId, Held>();

const overNetwork: Transport = async (request) => {
  const response = await fetch(request.url, { method: request.method, headers: request.headers, body: request.body, cache: 'no-store' });
  return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
};

async function prepare(): Promise<Ready> {
  if (typeof crypto === 'undefined' || !crypto.subtle) throw new IssuanceError('offer', 'This browser cannot make the keys a credential is bound to');
  if (remote) {
    const answer = await overNetwork({ method: 'GET', url: `${remote}/trust`, headers: {} });
    if (answer.status !== 200) throw new IssuanceError('offer', 'The issuer did not answer');
    const trusted: TrustDocument = JSON.parse(answer.body);
    const redirectUri = `${location.origin}${process.env.EXPO_BASE_URL ?? ''}/issued.html`;
    const wallet = await createWallet({ transport: overNetwork, provider: `${remote}/wallet-provider`, redirectUri, clientId: trusted.client_id, trust: trustFrom(trusted), onStep: (step) => listener?.(step) });
    return { wallet, origin: remote, transport: overNetwork };
  }
  const { createService } = await import('./kit/core.mjs');
  const service = await createService({ origin: LOCAL });
  const transport: Transport = (request) => service.handle(request);
  const wallet = await createWallet({ transport, provider: `${LOCAL}/wallet-provider`, redirectUri: 'https://wallet.login-wallet-concept.example/issued', clientId: service.clientId, trust: trustFrom(service.trust()), onStep: (step) => listener?.(step) });
  return { wallet, origin: LOCAL, transport };
}

function engine() {
  ready ??= prepare().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export type Opened = { source: Source; read: ReadOffer; session: Session | null; request: PresentationRequest | null };

/** Fetches a fresh offer from the issuer, reads its metadata, and pushes the authorization request. */
export async function open(source: Source, onStep: (step: Step) => void): Promise<Opened> {
  listener = onStep;
  const { wallet, origin, transport } = await engine();
  const { tenant, configuration } = SOURCES[source];
  const made = await transport({ method: 'GET', url: `${origin}/${tenant}/offers/new?configuration=${configuration}`, headers: {} });
  if (made.status !== 200) throw new IssuanceError('offer', 'The issuer did not make an offer');
  const read = await wallet.readOffer(JSON.parse(made.body).link);
  const session = await wallet.begin(read);
  const request = read.proofing ? await wallet.askProofing(session) : null;
  return { source, read, session, request };
}

/** Shows the issuer the credentials it asked for. Only Utah asks. */
export async function showHeld(opened: Opened) {
  if (!opened.session || !opened.request) return null;
  const { wallet } = await engine();
  const shown = await wallet.present(opened.session, opened.request, [...held.values()]);
  recordProofing();
  return shown;
}

export async function issuerPage(opened: Opened): Promise<IssuerPage> {
  const { wallet } = await engine();
  return wallet.page(opened.session!);
}

function inWindow(url: string, state: string) {
  return new Promise<string>((resolve, reject) => {
    const popup = window.open(url, 'issuer', 'popup,width=480,height=720');
    if (!popup) return reject(new IssuanceError('authorize', 'The browser blocked the issuer’s window'));
    const done = (finish: () => void) => {
      window.removeEventListener('message', heard);
      clearInterval(watch);
      finish();
    };
    const heard = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== popup || typeof event.data?.issued !== 'string') return;
      const back = new URL(event.data.issued, location.href);
      if (back.searchParams.get('state') !== state) return;
      done(() => resolve(back.href));
      popup.close();
    };
    const watch = setInterval(() => {
      if (popup.closed) done(() => reject(new IssuanceError('authorize', 'The issuer’s window was closed')));
    }, 500);
    window.addEventListener('message', heard);
  });
}

/** The person's answer on the issuer's page, then the token, nonce, key attestation and credential requests. */
export async function finish(opened: Opened, approve: boolean, onStep: (step: Step) => void) {
  listener = onStep;
  const { wallet } = await engine();
  const session = opened.session!;
  const redirect = remote && approve ? await inWindow(session.authorizeUrl, session.state) : await wallet.decide(session, approve);
  const credential = await wallet.finish(session, { redirect });
  const { card } = SOURCES[opened.source];
  held.set(card, credential);
  onStep('status');
  const status = await wallet.status(credential);
  receiveIssued(card, { status: status === 'valid' ? 'valid' : 'canceled', number: cardNumber(credential), format: credential.format, signer: credential.signedBy.cn ?? credential.issuerName, receivedAt: credential.receivedAt, expires: credential.expires, checkedAt: Date.now() });
  if (credential.previous?.canceled) await recheck('calid');
  return credential;
}

/** Fetches the issuer's signed status list and reads this credential's entry. */
export async function recheck(card: IssuedId) {
  const credential = held.get(card);
  if (!credential) return null;
  const { wallet } = await engine();
  const status = await wallet.status(credential);
  markIssued(card, status === 'valid' ? 'valid' : 'canceled', Date.now());
  return status;
}

export const holds = (card: IssuedId) => held.has(card);

export function facts(card: IssuedId) {
  const credential = held.get(card);
  if (!credential) return null;
  return { format: credential.format, type: credential.type, issuer: credential.issuer, signer: credential.signedBy, claims: credential.claims, size: credential.raw.length };
}

export function forget() {
  held.clear();
  ready = null;
}

export const say = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');
