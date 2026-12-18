import type { Bytes } from '../chip/bytes';
import { ocspResponse, requested } from './ocsp';
import type { Http } from './revocation';

const plain = (serial: string) => serial.toUpperCase().replace(/^(00)+(?=.)/, '');

export class SoftResponder {
  private revoked = new Map<string, Date>();
  private known = new Set<string>();
  down = false;
  asked = 0;

  constructor(private responder: { url: string; certificate: Bytes; keyPem: string }, serials: string[], private now: () => Date = () => new Date()) {
    serials.forEach((s) => this.known.add(plain(s)));
  }

  get url() {
    return this.responder.url;
  }

  revoke(serial: string, at: Date) {
    this.revoked.set(plain(serial), at);
  }

  restore(serial: string) {
    this.revoked.delete(plain(serial));
  }

  answer(request: Bytes): Bytes {
    const { id, serial, nonce } = requested(request);
    const at = this.revoked.get(plain(serial));
    const state = at ? { revokedAt: at } : this.known.has(plain(serial)) ? ('good' as const) : ('unknown' as const);
    return ocspResponse({ id, nonce, state, now: this.now(), responder: this.responder.certificate, keyPem: this.responder.keyPem });
  }

  http: Http = async (url, init) => {
    this.asked++;
    if (this.down) throw new Error('no answer');
    if (url !== this.responder.url || init.method !== 'POST' || !init.body) return { status: 404, body: new Uint8Array() };
    return { status: 200, body: this.answer(init.body) };
  };
}
