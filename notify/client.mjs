import { b64u, importBoxKey, open, replyContext, seal } from './envelope.mjs';

const text = new TextEncoder();

export async function assertion({ agency, privateJwk, audience = 'login-notify', now = Date.now() }) {
  const key = await globalThis.crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(text.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
  const claims = b64u(text.encode(JSON.stringify({ iss: agency, sub: agency, aud: audience, exp: Math.floor(now / 1000) + 120, jti: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))) })));
  const signature = await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64u(signature)}`;
}

export function agencyClient({ base, agency, privateJwk, boxPrivateJwk, audience, fetcher = fetch }) {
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
    async send({ recipient, template, category, body, thread, sendAt, expiresAt, reference, idempotencyKey = globalThis.crypto.randomUUID() }) {
      const { devices } = await call('GET', `/v1/recipients/${recipient}/keys`);
      const envelopes = {};
      for (const device of devices) {
        envelopes[device.id] = await seal({ body, context: { agency, recipient, category, template, device: device.id, thread }, deviceJwk: device.key, signingJwk: privateJwk });
      }
      return call('POST', '/v1/notifications', { recipient, template, thread, envelopes, send_at: sendAt, expires_at: expiresAt, reference }, { 'idempotency-key': idempotencyKey });
    },
    status: (id) => call('GET', `/v1/notifications/${id}`),
    cancel: (id) => call('DELETE', `/v1/notifications/${id}`),
    list: (query = '') => call('GET', `/v1/notifications${query}`),
    openThread: ({ recipient, reference, idempotencyKey = globalThis.crypto.randomUUID() }) => call('POST', '/v1/threads', { recipient, reference }, { 'idempotency-key': idempotencyKey }),
    thread: (id) => call('GET', `/v1/threads/${id}`),
    threads: (query = '') => call('GET', `/v1/threads${query}`),
    close: (id) => call('POST', `/v1/threads/${id}/close`),
    waiting: (thread) => call('GET', `/v1/replies${thread ? `?thread=${thread}` : ''}`),
    async read(reply) {
      const context = replyContext({ agency, recipient: reply.recipient, device: reply.device, thread: reply.thread });
      const body = await open({ envelope: reply.envelope, context, privateKey: await importBoxKey(boxPrivateJwk), agencyJwk: reply.signing_key });
      await call('POST', `/v1/replies/${reply.id}/ack`);
      return body;
    },
    webhook: (url) => call('PUT', '/v1/webhook', { url }),
    reports: () => call('GET', '/v1/reports'),
    audit: () => call('GET', '/v1/audit'),
  };
}
