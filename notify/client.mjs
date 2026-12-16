import { b64u, seal } from './envelope.mjs';

const text = new TextEncoder();

export async function assertion({ agency, privateJwk, audience = 'login-notify', now = Date.now() }) {
  const key = await globalThis.crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(text.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
  const claims = b64u(text.encode(JSON.stringify({ iss: agency, sub: agency, aud: audience, exp: Math.floor(now / 1000) + 120, jti: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))) })));
  const signature = await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64u(signature)}`;
}

/**
 * The same assertion signed with the RSA key behind the certificate an integration already has at Login.gov, as its
 * sign-in does. It is all a new integration needs to turn notifications on and register a message key.
 */
export async function certificateAssertion({ issuer, privateKeyPem, audience = 'login-notify', now = Date.now() }) {
  const der = Uint8Array.from(atob(privateKeyPem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await globalThis.crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const head = b64u(text.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64u(text.encode(JSON.stringify({ iss: issuer, sub: issuer, aud: audience, exp: Math.floor(now / 1000) + 120, jti: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))) })));
  const signature = await globalThis.crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, text.encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64u(signature)}`;
}

/**
 * `agency` is the integration's short id, which is also bound into every sealed message. `privateJwk` is its P-256
 * message key. Give `issuer` and `privateKeyPem` instead to authenticate with the Login.gov certificate.
 */
export function agencyClient({ base, agency, privateJwk, issuer, privateKeyPem, audience, fetcher = fetch }) {
  const bearer = () => (privateKeyPem ? certificateAssertion({ issuer, privateKeyPem, audience }) : assertion({ agency, privateJwk, audience }));
  const call = async (method, path, body, headers = {}) => {
    const response = await fetcher(new URL(path, base), {
      method,
      headers: { authorization: `Bearer ${await bearer()}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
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
    service: () => call('GET', '/v1/service'),
    enable: (key) => call('POST', '/v1/service', key ? { key } : {}),
    addKey: (key) => call('POST', '/v1/keys', { key }),
    retireKey: (kid) => call('DELETE', `/v1/keys/${kid}`),
    proposeTemplate: (template) => call('POST', '/v1/templates', template),
    testRecipients: (recipients) => call('PUT', '/v1/test-recipients', { recipients }),
    goLive: (fallback) => call('POST', '/v1/go-live', { fallback }),
    usage: () => call('GET', '/v1/usage'),
    audit: () => call('GET', '/v1/audit'),
  };
}
