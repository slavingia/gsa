import { b64u, signJwt } from './keys.mjs';

export const assertion = ({ agency, privateJwk, audience = 'login-delegate', now = Date.now() }) =>
  signJwt({ iss: agency, sub: agency, aud: audience, exp: Math.floor(now / 1000) + 120, jti: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))) }, privateJwk);

function caller(base, fetcher, authorization) {
  return async (method, path, body) => {
    const response = await fetcher(new URL(path, base), { method, headers: { authorization: `Bearer ${await authorization()}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const answer = await response.json();
    if (!response.ok) throw Object.assign(new Error(answer.message ?? answer.error), { status: response.status, code: answer.error, answer });
    return answer;
  };
}

/** Everything an agency does: say whom it lists, record or refuse what two people signed, ask whether it still stands, and end it. */
export function agencyClient({ base, agency, privateJwk, audience, fetcher = fetch }) {
  const call = caller(base, fetcher, () => assertion({ agency, privateJwk, audience }));
  return {
    standing: () => call('GET', '/v1/standing'),
    list: (representative, forms, organization = null) => call('PUT', `/v1/standing/${representative}`, { forms, organization }),
    appointments: (query = '') => call('GET', `/v1/appointments${query}`),
    appointment: (id) => call('GET', `/v1/appointments/${id}`),
    record: (id, record) => call('POST', `/v1/appointments/${id}/record`, { record }),
    refuse: (id, reason) => call('POST', `/v1/appointments/${id}/refuse`, { reason }),
    end: (id, reason) => call('POST', `/v1/appointments/${id}/end`, { reason }),
    acting: (id, representative) => call('POST', `/v1/appointments/${id}/acting`, { representative }),
    audit: () => call('GET', '/v1/audit'),
  };
}

/** What the Login.gov app would call for the person holding the phone, whichever side of an appointment they are on. */
export function personClient({ base, token, fetcher = fetch }) {
  const call = caller(base, fetcher, async () => token);
  return {
    me: () => call('GET', '/v1/me'),
    start: (request) => call('POST', '/v1/requests', request),
    open: (code) => call('POST', '/v1/requests/open', { code }),
    approve: (id, choices) => call('POST', `/v1/requests/${id}/approve`, choices),
    accept: (id) => call('POST', `/v1/requests/${id}/accept`, { declaration: true }),
    decline: (id) => call('POST', `/v1/requests/${id}/decline`),
    report: (id) => call('POST', `/v1/requests/${id}/report`),
    cancel: (id) => call('DELETE', `/v1/requests/${id}`),
    requests: () => call('GET', '/v1/me/requests'),
    appointments: () => call('GET', '/v1/me/appointments'),
    visit: (id) => call('POST', `/v1/me/appointments/${id}/visit`),
    end: (id) => call('DELETE', `/v1/me/appointments/${id}`),
  };
}
