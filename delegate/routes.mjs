// The routes of the service, for whatever carries the requests to it: `server.mjs` over HTTP, or `local.mjs` inside a page.

import { ACCOUNTS, AGENCIES, LIMITS, REASONS, STANDING } from './forms.mjs';
import { Refused } from './service.mjs';

/** The invented agencies list the invented representatives, as each would do itself through the API. */
export function seed(service) {
  for (const { agency, account, forms, organization } of STANDING) service.setStanding(service.agencies.get(agency), service.sub(agency, account), { forms, organization });
}

export function routesOf({ service, keys, demo = false }) {
  const routes = [
    ['GET', /^\/v1\/standing$/, 'agency', (who) => ({ listed: service.standingFor(who) })],
    ['PUT', /^\/v1\/standing\/([\w-]+)$/, 'agency', (who, m, body) => service.setStanding(who, m[1], body)],
    ['GET', /^\/v1\/appointments$/, 'agency', (who, m, body, query) => ({ appointments: service.appointmentsFor(who, Object.fromEntries(query)) })],
    ['GET', /^\/v1\/appointments\/(apt_\w+)$/, 'agency', (who, m) => service.agencyView(service.owned(who, m[1]))],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/record$/, 'agency', (who, m, body) => service.record(who, m[1], body)],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/refuse$/, 'agency', (who, m, body) => service.refuse(who, m[1], body)],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/end$/, 'agency', (who, m, body) => service.endByAgency(who, m[1], body)],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/acting$/, 'agency', (who, m, body) => service.acting(who, m[1], body)],
    ['GET', /^\/v1\/audit$/, 'agency', (who) => ({ entries: service.auditFor(who) })],
    ['GET', /^\/v1\/me$/, 'person', (who) => service.me(who)],
    ['POST', /^\/v1\/requests$/, 'person', (who, m, body) => service.start(who, body), 201],
    ['POST', /^\/v1\/requests\/open$/, 'person', (who, m, body) => service.open(who, body?.code)],
    ['POST', /^\/v1\/requests\/(req_\w+)\/approve$/, 'person', (who, m, body) => service.approve(who, m[1], body), 201],
    ['POST', /^\/v1\/requests\/(req_\w+)\/accept$/, 'person', (who, m, body) => service.accept(who, m[1], body), 201],
    ['POST', /^\/v1\/requests\/(req_\w+)\/decline$/, 'person', (who, m) => service.decline(who, m[1])],
    ['POST', /^\/v1\/requests\/(req_\w+)\/report$/, 'person', (who, m) => service.report(who, m[1])],
    ['DELETE', /^\/v1\/requests\/(req_\w+)$/, 'person', (who, m) => service.cancel(who, m[1])],
    ['GET', /^\/v1\/me\/requests$/, 'person', (who) => ({ requests: service.requestsOf(who) })],
    ['GET', /^\/v1\/me\/appointments$/, 'person', (who) => service.appointmentsOf(who)],
    ['POST', /^\/v1\/me\/appointments\/(apt_\w+)\/visit$/, 'person', (who, m) => service.visit(who, m[1])],
    ['DELETE', /^\/v1\/me\/appointments\/(apt_\w+)$/, 'person', (who, m) => service.end(who, m[1])],
    ['GET', /^\/v1\/forms$/, 'open', () => ({ agencies: service.directory(), reasons: REASONS, limits: LIMITS, audience: service.audience })],
    ['GET', /^\/v1\/keys$/, 'open', () => ({ issuer: service.issuer, keys: [{ ...service.jwk, alg: 'ES256', use: 'sig' }] })],
    ['GET', /^\/health$/, 'open', () => ({ ok: true, demo })],
  ];
  if (demo) {
    // Only where nothing real is at stake: the demo signs in as an invented person, and plays the invented agencies with keys made on first run.
    routes.push(['POST', /^\/demo\/sessions$/, 'demo', (who, m, body) => service.signIn(body?.account), 201]);
    routes.push(['GET', /^\/demo\/setup$/, 'demo', () => ({
      people: ACCOUNTS,
      agencies: AGENCIES.map((a) => ({ id: a.id, name: a.name, privateJwk: keys.agencies[a.id].privateJwk, people: ACCOUNTS.map((p) => ({ account: p.id, name: p.name, sub: service.sub(a.id, p.id) })) })),
    })]);
  }
  return routes;
}

/**
 * Answers one request with a status and a body.
 * `agency` checks an agency's assertion. Over HTTP that is one call; in a browser the signature has to be checked first, and that takes a moment.
 * `local` says whether the request came from this computer under its own name, which the demo routes insist on.
 */
export async function answer(routes, service, { method, path, query = new URLSearchParams(), authorization, body, local = true, agency = (header) => service.authenticate(header) }) {
  const route = routes.find(([m, pattern]) => m === method && pattern.test(path));
  try {
    if (!route) throw new Refused(404, 'not_found', 'No such route');
    const [, pattern, kind, run, status = 200] = route;
    if (kind === 'demo' && !local) throw new Refused(404, 'not_found', 'No such route');
    const who = kind === 'agency' ? await agency(authorization) : kind === 'person' ? service.session(authorization) : null;
    return { status, body: run(who, pattern.exec(path), body, query) };
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    return { status: e.status, body: { error: e.code, message: e.message, ...e.extra }, retry: e.extra?.retry_after };
  }
}
