import type { PersonaId } from '../data';
import type { ScenarioId } from '../scenarios';
import type { Frame } from './qr';

export const sampleMark = 'Concept, sample data';
export const verificationStart = (id: ScenarioId | null) => id === 'ask' || id === 'answer' || id === 'answer-no';
export const browser = typeof document !== 'undefined';
export const available = !browser || typeof BroadcastChannel === 'function';

function root() {
  const entry = document.querySelector<HTMLScriptElement>('script[src*="_expo/static/js/web/"]')?.src;
  return entry ? new URL('../../../../', entry) : new URL('./', location.href);
}

export function openOtherPhone(asker: PersonaId) {
  const start = asker === 'jordan' ? 'ask' : 'answer';
  window.open(new URL('?start=' + start, root()).href, '_blank', 'noopener');
}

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
