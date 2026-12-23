import { sha256 } from '@noble/hashes/sha2.js';

import { base64url, bodyOf, utf8, type Request, type Transport } from './wire';

export type Attestor = {
  platform: 'ios' | 'android';
  enrol(clientDataHash: Uint8Array): Promise<{ keyId: string; attestation: string | string[] }>;
  assert(keyId: string, clientData: Uint8Array): Promise<string>;
};

export type Kept = { get(): string | null; set(keyId: string | null): void };

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

export function attested(transport: Transport, attestor: Attestor, base: string, kept: Kept, now: () => number = Date.now): Transport {
  const origin = new URL(base).origin;
  let offered: boolean | null = null;

  async function challenge() {
    const keyId = kept.get();
    const query = keyId ? `?platform=${attestor.platform}&key_id=${encodeURIComponent(keyId)}` : '';
    const answer = await transport({ url: `${origin}/api/internal/app_attestation/challenge${query}`, method: 'GET', headers: { Accept: 'application/json', 'X-Login-App': '1' }, redirect: 'refuse' });
    if (answer.status !== 200) {
      offered = false;
      return null;
    }
    const body = JSON.parse(answer.body) as { challenge: string; enrolled?: boolean };
    offered = true;
    return { challenge: body.challenge, enrolled: body.enrolled ?? !!keyId, keyId };
  }

  return async (request: Request) => {
    if (request.method === 'GET' || (offered === false && !request.challenge)) return transport(request);
    let header: string | null = null;
    try {
      const asked = request.challenge ? { challenge: request.challenge, enrolled: !!kept.get(), keyId: kept.get() } : await challenge();
      if (asked) {
        const clientData = utf8(JSON.stringify({ challenge: asked.challenge, method: request.method, path: new URL(request.url).pathname, body_sha256: hex(sha256(utf8(bodyOf(request)))), iat: Math.floor(now() / 1000) }));
        let keyId = asked.enrolled ? asked.keyId : null;
        let attestation: string | string[] | undefined;
        if (!keyId) {
          const made = await attestor.enrol(sha256(clientData));
          keyId = made.keyId;
          attestation = made.attestation;
          kept.set(keyId);
        }
        const assertion = await attestor.assert(keyId, clientData);
        header = `v1.${base64url(utf8(JSON.stringify({ platform: attestor.platform, key_id: keyId, client_data: base64url(clientData), assertion, ...(attestation ? { attestation } : {}) })))}`;
      }
    } catch {
      header = null;
    }
    const answer = await transport(header ? { ...request, headers: { ...request.headers, 'X-Login-App-Attestation': header } } : request);
    if (header && answer.attestation === 'rejected') kept.set(null);
    return answer;
  };
}
