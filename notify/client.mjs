import { b64u, open, seal, statementOf, unb64u } from './envelope.mjs';

const text = new TextEncoder();

export async function assertion({ agency, privateJwk, audience = 'login-notify', now = Date.now() }) {
  const key = await globalThis.crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(text.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
  const claims = b64u(text.encode(JSON.stringify({ iss: agency, sub: agency, aud: audience, exp: Math.floor(now / 1000) + 120, jti: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))) })));
  const signature = await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64u(signature)}`;
}

export function agencyClient({ base, agency, privateJwk, audience, fetcher = fetch }) {
  const call = async (method, path, body, headers = {}) => {
    const response = await fetcher(new URL(path, base), {
      method,
      headers: { authorization: `Bearer ${await assertion({ agency, privateJwk, audience })}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const answer = await response.json();
    if (!response.ok) throw Object.assign(new Error(answer.message ?? answer.error), { status: response.status, code: answer.error, answer });
    return answer;
  };
  return {
    keys: (recipient) => call('GET', `/v1/recipients/${recipient}/keys`),
    async send({ recipient, template, category, body, sendAt, expiresAt, reference, idempotencyKey = globalThis.crypto.randomUUID() }) {
      const { devices } = await call('GET', `/v1/recipients/${recipient}/keys`);
      const envelopes = {};
      for (const device of devices) {
        envelopes[device.id] = await seal({ body, context: { agency, recipient, category, template, device: device.id }, deviceJwk: device.key, signingJwk: privateJwk });
      }
      return call('POST', '/v1/notifications', { recipient, template, envelopes, send_at: sendAt, expires_at: expiresAt, reference }, { 'idempotency-key': idempotencyKey });
    },
    status: (id) => call('GET', `/v1/notifications/${id}`),
    cancel: (id) => call('DELETE', `/v1/notifications/${id}`),
    list: (query = '') => call('GET', `/v1/notifications${query}`),
    webhook: (url) => call('PUT', '/v1/webhook', { url }),
    reports: () => call('GET', '/v1/reports'),
    /**
     * The replies to one notice, opened with the agency's reply key. Each is checked against the signing key of
     * the phone it came from, which the service lists with the recipient's keys.
     */
    async replies(id, { replyPrivateJwk, recipient }) {
      const [{ replies }, { devices }] = await Promise.all([call('GET', `/v1/notifications/${id}/replies`), call('GET', `/v1/recipients/${recipient}/keys`)]);
      const signers = Object.fromEntries(devices.map((d) => [d.id, d.sign_key]));
      const out = [];
      for (const r of replies) {
        if (!signers[r.device]) continue;
        const body = await open({ envelope: r.envelope, context: { agency, recipient: r.recipient, reply: id, device: r.device }, privateJwk: replyPrivateJwk, agencyJwk: signers[r.device] });
        out.push({ id: r.id, sent_at: r.sent_at, device: r.device, body, ...(body.signature ? { signed: await checkSigned({ body, agency, recipient: r.recipient, notice: id, signer: signers[r.device] }) } : {}) });
      }
      return out;
    },
    audit: () => call('GET', '/v1/audit'),
  };
}

/**
 * Checks an answer that carries documents and a signature: each document's SHA-256 matches its bytes, and the phone's
 * key signed the statement over exactly those hashes. Returns what an agency would keep as the record of signing.
 */
export async function checkSigned({ body, agency, recipient, notice, signer }) {
  const hashes = [];
  for (const d of body.documents ?? []) {
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', unb64u(d.data)));
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
    if (hex !== d.sha256) throw new Error(`Document ${d.name} does not match its hash`);
    hashes.push(hex);
  }
  const about = statementOf({ agency, recipient, notice, statement: body.signature.statement, documents: hashes, signedAt: body.signature.signed_at });
  const key = await globalThis.crypto.subtle.importKey('jwk', signer, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const good = await globalThis.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(body.signature.sig), text.encode(about));
  if (!good) throw new Error('The signature does not match the statement and documents');
  return { ok: true, statement: body.signature.statement, signed_at: body.signature.signed_at, documents: hashes, device: body.signature.key };
}
