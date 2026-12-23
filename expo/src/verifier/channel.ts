import type { PersonaId } from '../data';
import type { ScenarioId } from '../scenarios';
import type { Frame } from './qr';

export const sampleMark = 'Concept, sample data';
const starts: (ScenarioId | null)[] = ['ask', 'answer', 'answer-no', 'ready', 'need', 'need-clip', 'need-jordan', 'need-casey', 'rosa-verified', 'ask-senior', 'ask-property', 'ask-phone'];
export const verificationStart = (id: ScenarioId | null) => starts.includes(id);
export const browser = typeof document !== 'undefined';
export const available = !browser || typeof BroadcastChannel === 'function';

export function root() {
  const entry = document.querySelector<HTMLScriptElement>('script[src*="_expo/static/js/web/"]')?.src;
  return entry ? new URL('../../../../', entry) : new URL('./', location.href);
}

export function openOtherPhone(asker: PersonaId, scenario: ScenarioId | null) {
  const start = scenario === 'ask-senior' || scenario === 'ask-phone' ? 'rosa-verified' : asker === 'jordan' ? 'ask' : 'answer';
  window.open(new URL('?start=' + start, root()).href, '_blank', 'noopener');
}

export function openDesk() {
  window.open(new URL('?start=desk', root()).href, '_blank', 'noopener');
}

export const needUrl = (text: string) => new URL('?need=' + text, root()).href;
export const openLink = (link: string) => window.open(link, '_blank', 'noopener');

export const proofLink = (fragment: string) => new URL('?start=desk#' + fragment, root()).href;

const channel = () => new BroadcastChannel('login-sample-camera:' + root().pathname);

export function showCode(capture: () => Frame) {
  const bus = channel();
  bus.onmessage = ({ data }) => {
    if (data === 'scan') bus.postMessage(capture());
  };
  return () => bus.close();
}

export function scanCode(receive: (frame: Frame) => void) {
  const bus = channel();
  const scan = () => bus.postMessage('scan');
  const timer = setInterval(scan, 650);
  const close = () => {
    clearInterval(timer);
    bus.close();
  };
  bus.onmessage = ({ data }: MessageEvent<Frame>) => {
    if (!(data?.data instanceof Uint8ClampedArray) || !Number.isInteger(data.width) || data.width !== data.height ||
      data.width < 1 || data.width > 1200 || data.data.length !== data.width ** 2 * 4) return;
    close();
    receive(data);
  };
  scan();
  return close;
}
