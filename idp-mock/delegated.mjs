// Acting on a person's behalf: an assistant the person is signed in to (America.gov is the one Login.gov's
// Rules of Use name) asks an agency application to do something for them.
//
// The sign-in server asks the person first, once per agency application and per set of actions. It then hands
// the assistant an access token for one request. The token is signed by the sign-in server and encrypted to the
// agency application's key, so the assistant carries it and cannot read it. It lasts two minutes, works once,
// and names the person (by the identifier that application already knows them by), the assistant acting, and
// the actions agreed to. The assistant does not keep it. The person can withdraw the authorization at any time.
//
// Standard pieces only: a JWT (RFC 7519) signed with ES256, with the acting party in `act` (RFC 8693) and the
// permitted actions in `authorization_details` (RFC 9396), inside a JWE (RFC 7516) with ECDH-ES and A256GCM.
// This is a mock for tests. No agency application accepts these tokens.
import { createCipheriv, createDecipheriv, createHash, createPublicKey, diffieHellman, generateKeyPairSync, randomBytes, randomUUID, sign, verify } from 'node:crypto';

export const TOKEN_SECONDS = 120;
export const ACTION_TYPE = 'agency_action';

const b64u = (data) => Buffer.from(data).toString('base64url');
const json = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = (key) => key.export({ format: 'jwk' });

/** RFC 7518 4.6.2, one round: enough for a 256-bit key. */
function concatKdf(secret, enc) {
  const lengthed = (data) => Buffer.concat([Buffer.from([0, 0, 0, data.length]), data]);
  return createHash('sha256').update(Buffer.concat([Buffer.from([0, 0, 0, 1]), secret, lengthed(Buffer.from(enc)), lengthed(Buffer.alloc(0)), lengthed(Buffer.alloc(0)), Buffer.from([0, 0, 1, 0])])).digest();
}

/** Encrypts to a P-256 public key. Whoever holds only the public key cannot read what comes out. */
export function seal(plaintext, recipientJwk, kid) {
  const ephemeral = pair();
  const header = b64u(JSON.stringify({ alg: 'ECDH-ES', enc: 'A256GCM', cty: 'JWT', kid, epk: jwk(ephemeral.publicKey) }));
  const key = concatKdf(diffieHellman({ privateKey: ephemeral.privateKey, publicKey: createPublicKey({ key: recipientJwk, format: 'jwk' }) }), 'A256GCM');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(header));
  const text = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return [header, '', b64u(iv), b64u(text), b64u(cipher.getAuthTag())].join('.');
}

export function unseal(token, privateKey) {
  const [header, wrapped, iv, text, tag] = String(token).split('.');
  const { alg, enc, epk } = json(header);
  if (alg !== 'ECDH-ES' || enc !== 'A256GCM' || wrapped !== '') throw new Error('unsupported_token');
  const key = concatKdf(diffieHellman({ privateKey, publicKey: createPublicKey({ key: epk, format: 'jwk' }) }), 'A256GCM');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(header));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(text, 'base64url')), decipher.final()]).toString('utf8');
}

/**
 * The agency application's side: everything it must check before serving a request made on someone's behalf.
 * Returns the claims, or throws with the reason. `seen` is the application's own record of token ids, so that a
 * token works once.
 */
export function readAccessToken(token, { privateKey, issuer, issuerKey, audience, action, seen, now = Date.now() }) {
  let signed;
  try {
    signed = unseal(token, privateKey);
  } catch {
    throw new Error('unreadable');
  }
  const [head, body, signature] = signed.split('.');
  if (json(head).alg !== 'ES256' || !verify('sha256', Buffer.from(`${head}.${body}`), { key: createPublicKey({ key: issuerKey, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))) throw new Error('bad_signature');
  const claims = json(body);
  if (claims.iss !== issuer) throw new Error('wrong_issuer');
  if (claims.aud !== audience) throw new Error('wrong_audience');
  if (!(claims.exp * 1000 > now) || claims.iat * 1000 > now + 5000) throw new Error('expired');
  if (!claims.act?.sub) throw new Error('no_actor');
  const allowed = (claims.authorization_details ?? []).filter((d) => d.type === ACTION_TYPE).flatMap((d) => d.actions);
  if (!allowed.includes(action)) throw new Error('action_not_authorized');
  if (seen.has(claims.jti)) throw new Error('replayed');
  seen.add(claims.jti);
  return claims;
}

/**
 * An invented agency application with two things an assistant may do there. It holds its own private key; the
 * sign-in server is given only the public half, as an application would register it.
 */
export function createAgencyApp({ id = 'urn:gov:gsa:openidconnect.profiles:sp:sso:example:benefits', name = 'Example Benefits Office', now = () => Date.now() } = {}) {
  const keys = pair();
  const seen = new Set();
  const cases = new Map();
  const served = [];
  const registration = {
    id,
    name,
    key: { ...jwk(keys.publicKey), kid: 'example-benefits-1', use: 'enc' },
    requires_verified_identity: true,
    shares: ['Your name', 'Your date of birth'],
    actions: {
      'status.read': { label: 'Check the status of your application' },
      'application.submit': { label: 'Submit an application for you' },
    },
  };
  return {
    registration,
    served,
    /** The application's API. `trust` is what it learned from the sign-in server when it was set up. */
    request(action, token, trust) {
      let claims;
      try {
        claims = readAccessToken(token, { privateKey: keys.privateKey, issuer: trust.issuer, issuerKey: trust.key, audience: id, action, seen, now: now() });
      } catch (error) {
        return { status: 401, error: error.message };
      }
      served.push({ action, sub: claims.sub, actor: claims.act.sub });
      if (action === 'application.submit') {
        if (!cases.has(claims.sub)) cases.set(claims.sub, { number: `EX-${1000 + cases.size + 1}`, state: 'received', by: claims.act.sub });
        return { status: 201, case: cases.get(claims.sub) };
      }
      return { status: 200, case: cases.get(claims.sub) ?? null };
    },
  };
}

/** The sign-in server's side: who agreed to what, and the tokens that follow from it. */
export function createDelegation({ issuer, assistant = { id: 'urn:gov:gsa:openidconnect.profiles:sp:sso:gsa:america', name: 'America.gov' }, applications = [], now = () => Date.now() }) {
  const signing = pair();
  const apps = new Map(applications.map((app) => [app.id, app]));
  const grants = new Map();
  const outbox = [];
  const audit = [];
  const key = (account, app) => `${account}\n${app}`;
  const live = (account, app) => grants.get(key(account, app)) ?? null;
  const labels = (app, actions) => actions.map((a) => apps.get(app).actions[a].label);

  return {
    assistant,
    applications: [...apps.values()],
    application: (id) => apps.get(id) ?? null,
    /** What an agency application fetches once to trust this server's signature. */
    trust: { issuer, key: { ...jwk(signing.publicKey), kid: 'login-delegation-1', use: 'sig', alg: 'ES256' } },
    outbox,
    audit,
    /** Whether the person has agreed to every one of these actions at this application. */
    covers(account, app, actions) {
      const grant = live(account, app);
      return !!grant && actions.every((a) => grant.actions.includes(a));
    },
    grantsFor: (account) => [...grants.values()].filter((g) => g.account === account).map((g) => ({ id: g.id, application: g.application, name: apps.get(g.application).name, actions: g.actions, labels: labels(g.application, g.actions), since: g.since })),
    /** The person said yes. Actions add to what they agreed to before at the same application, and an email tells them. */
    allow(account, app, actions) {
      const application = apps.get(app);
      if (!application || !actions.length || !actions.every((a) => application.actions[a])) throw new Error('unknown_action');
      const before = live(account, app);
      const grant = { id: before?.id ?? randomUUID(), account, application: app, actions: [...new Set([...(before?.actions ?? []), ...actions])], since: before?.since ?? new Date(now()).toISOString() };
      grants.set(key(account, app), grant);
      audit.push({ at: now(), event: 'authorized', account, application: app, actions });
      outbox.push({ to: account, subject: `You let ${assistant.name} act for you at ${application.name}`, lines: [`${assistant.name} can now: ${labels(app, grant.actions).join('; ')}.`, `Shared with ${application.name} each time: ${application.shares.join(', ')}.`, 'To change or remove this, open your Login.gov account and choose Connections.', 'If this was not you, remove it there and change your password.'] });
      return grant;
    },
    /** Withdrawing stops new tokens at once. A token already issued runs out within two minutes. */
    withdraw(account, grantId) {
      for (const [k, grant] of grants) {
        if (grant.account === account && grant.id === grantId) {
          grants.delete(k);
          audit.push({ at: now(), event: 'withdrawn', account, application: grant.application, actions: grant.actions });
          return true;
        }
      }
      return false;
    },
    /**
     * One token for one request. Refused unless the person is signed in now, has agreed to this action, and is
     * verified when the application needs that. Only the application can read the result.
     */
    token(account, app, action, { signedIn, verified, identity = {} }) {
      const application = apps.get(app);
      if (!signedIn) throw new Error('not_signed_in');
      if (!application?.actions[action]) throw new Error('unknown_action');
      if (!this.covers(account, app, [action])) throw new Error('not_authorized');
      if (application.requires_verified_identity && !verified) throw new Error('identity_not_verified');
      const at = Math.floor(now() / 1000);
      const claims = {
        iss: issuer,
        aud: app,
        // The identifier this application already knows the person by when they sign in to it directly.
        sub: createHash('sha256').update(`${app}\n${account}`).digest('hex').slice(0, 32),
        act: { sub: assistant.id },
        authorization_details: [{ type: ACTION_TYPE, actions: [action] }],
        identity_verified: !!verified,
        ...identity,
        iat: at,
        exp: at + TOKEN_SECONDS,
        jti: randomUUID(),
      };
      const head = b64u(JSON.stringify({ alg: 'ES256', typ: 'at+jwt', kid: 'login-delegation-1' }));
      const body = b64u(JSON.stringify(claims));
      const signed = `${head}.${body}.${b64u(sign('sha256', Buffer.from(`${head}.${body}`), { key: signing.privateKey, dsaEncoding: 'ieee-p1363' }))}`;
      audit.push({ at: now(), event: 'token', account, application: app, actions: [action], jti: claims.jti });
      return seal(signed, application.key, application.key.kid);
    },
  };
}
