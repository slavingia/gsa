import { randomBytes } from '@noble/hashes/utils.js';

import type { PersonaId } from '../data';
import { b64u } from '../online/b64';
import type { ScenarioId } from '../scenarios';
import { ask, checkedRecords, current, lifetime } from './proof';
import type { Records, Request } from './questions';

export const sampleMark = 'Concept, sample data';
export const pairedStart = (id: ScenarioId | null) => id === 'ask' || id === 'answer' || id === 'answer-no';
export const available = typeof document !== 'undefined' && typeof BroadcastChannel === 'function';

function root() {
  const entry = document.querySelector<HTMLScriptElement>('script[src*="_expo/static/js/web/"]')?.src;
  return entry ? new URL('../../../../', entry) : new URL('./', location.href);
}

export function openOtherPhone(asker: PersonaId) {
  const start = asker === 'jordan' ? 'ask' : 'answer';
  window.open(new URL('?start=' + start, root()).href, '_blank', 'noopener');
}

export async function sampleRecords(id: ScenarioId | null, signal: AbortSignal): Promise<Records> {
  const sample = id === 'answer-no' ? 'jordan-at-limit' : id === 'ask' ? 'casey' : 'jordan';
  const response = await fetch(new URL(`sample-${sample}.json`, root()), { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('No sample');
  return checkedRecords(await response.json());
}

type Attempt = ReturnType<typeof ask>;
type Message =
  | { type: 'listening' }
  | { type: 'offer'; asker: PersonaId; nonce: string }
  | { type: 'ready'; nonce: string; peer: string }
  | { type: 'request'; peer: string; request: Request }
  | { type: 'reply'; nonce: string; envelope: string }
  | { type: 'cancel'; nonce: string };

function channel() {
  const bus = new BroadcastChannel('login-sample-questions:' + root().pathname);
  return { bus, send: (message: Message) => bus.postMessage(message) };
}

function expiry(request: Request, onExpire: () => void) {
  return setTimeout(onExpire, Math.max(0, request.issued + lifetime - Date.now()));
}

export function listen(id: PersonaId, receive: (request: Request) => void) {
  const { bus, send } = channel();
  const peer = b64u(randomBytes(16));
  bus.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data?.type === 'offer' && data.asker !== id) {
      send({ type: 'ready', peer, nonce: data.nonce });
    } else if (data?.type === 'request' && data.peer === peer && current(data.request) && data.request.asker !== id) {
      receive(data.request);
    }
  };
  send({ type: 'listening' });
  return () => bus.close();
}

export function watch(request: Request, end: () => void) {
  const { bus } = channel();
  const timer = expiry(request, end);
  bus.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data?.type === 'cancel' && data.nonce === request.nonce) end();
  };
  return () => {
    clearTimeout(timer);
    bus.close();
  };
}

export function sendReply(request: Request, envelope: string) {
  const { bus, send } = channel();
  send({ type: 'reply', nonce: request.nonce, envelope });
  bus.close();
}

export function present(attempt: Attempt, onReady: () => void, finish: (result: ReturnType<Attempt['open']> | 'expired') => void) {
  const { bus, send } = channel();
  const { request } = attempt;
  const { asker, nonce } = request;
  let paired = false;
  let done = false;
  const timer = expiry(request, () => {
    if (done) return;
    done = true;
    finish('expired');
  });
  const offer = () => send({ type: 'offer', asker, nonce });
  const cancel = () => {
    if (!done) send({ type: 'cancel', nonce });
  };
  bus.onmessage = ({ data }: MessageEvent<Message>) => {
    if (done) return;
    if (!paired && data?.type === 'listening') offer();
    if (!paired && data?.type === 'ready' && data.nonce === nonce) {
      paired = true;
      send({ type: 'request', peer: data.peer, request });
      onReady();
    }
    if (paired && data?.type === 'reply' && data.nonce === nonce) {
      done = true;
      finish(current(request) ? attempt.open(data.envelope) : 'expired');
    }
  };
  window.addEventListener('pagehide', cancel);
  offer();
  return () => {
    window.removeEventListener('pagehide', cancel);
    clearTimeout(timer);
    cancel();
    bus.close();
  };
}
