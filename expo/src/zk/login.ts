// Login with America's part of a sealed amount: it signs seals it cannot open. With a service named in the address
// (?seal=<service URL on this machine>) or in the build (EXPO_PUBLIC_SEAL_SERVICE) the signature comes from that
// service, over the contract in SEALED.md. Without one the page acts the signature itself with a key it makes for the
// visit and never stores, so the static site shows every step.
import { p256 } from '@noble/curves/nist.js';

import { isDemoPublicKey, json, lifetime } from '../proof/income';
import { utf8 } from './group';
import { b64, header, sealDay, type Fact, type Status, type Trust } from './sealed';

const ACTED_ISSUER = 'acted:login.gov';
const ACTED_KID = 'acted-for-this-visit';

const LOCAL = new Set(['127.0.0.1', 'localhost', '[::1]']);

function service(value: string | null | undefined, anyHost: boolean) {
  try {
    const url = value ? new URL(value) : null;
    if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:') || url.search || url.hash || url.username || url.password) return null;
    return anyHost || LOCAL.has(url.hostname) ? url.href.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

/**
 * A link can point this page only at a service on the same machine, so no link can make it take another host for
 * Login with America. A build can name any host, and that is a decision made by whoever builds it.
 */
function named() {
  const linked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('seal');
  return service(linked, false) ?? service(process.env.EXPO_PUBLIC_SEAL_SERVICE, true);
}

/** The Login with America service this visit signs and checks against, or null when signatures are acted. */
export const sealService = named();

export type Signed = { trust: Trust; tokens: string[] };
type Request = { fact: Fact; year: number; status: Status; seals: string[] };

async function call<T>(path: string, signal?: AbortSignal, body?: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = 'Bearer ' + token;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(sealService + path, {
    method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
  });
  if (!response.ok) throw new Error('The service answered ' + response.status);
  return response.json();
}

/** Login with America's public keys, from the service itself. Nothing about a person or a proof is sent to get them. */
export async function loginKeys(signal?: AbortSignal): Promise<Trust> {
  const { issuer, keys } = await call<{ issuer: unknown; keys: unknown }>('/api/sealed_facts/keys', signal);
  if (typeof issuer !== 'string' || !Array.isArray(keys)) throw new Error('Unreadable keys');
  const trust: Trust = { issuer, keys: {} };
  for (const { kid, kty, crv, x, y } of keys) {
    const key = { kty, crv, x, y };
    if (typeof kid === 'string' && isDemoPublicKey(key)) trust.keys[kid] = key;
  }
  if (!Object.keys(trust.keys).length) throw new Error('No keys');
  return trust;
}

function acted({ fact, year, status, seals }: Request): Signed {
  const secret = p256.utils.randomSecretKey();
  const point = p256.getPublicKey(secret, false);
  const iat = sealDay();
  const tokens = seals.map((seal) => {
    const input = header(ACTED_KID) + '.' + json({ iss: ACTED_ISSUER, fact, year, status, seal, iat, exp: iat + lifetime });
    return input + '.' + b64(p256.sign(utf8(input), secret, { lowS: false }));
  });
  const key = { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) };
  return { trust: { issuer: ACTED_ISSUER, keys: { [ACTED_KID]: key } }, tokens };
}

/**
 * Asks Login with America to sign the seals. What goes out is the fact's name, its year, its status and the seals. The amount
 * and the numbers that open the seals never leave the phone.
 *
 * An agency's app already holds the person's access token from signing in. This prototype has no real sign-in on this
 * path, so the mock hands the sample account a token for the agency app that seals this fact: that one route exists only in the mock.
 */
export async function askLogin(request: Request, signal?: AbortSignal): Promise<Signed> {
  if (!sealService) return acted(request);
  const trust = await loginKeys(signal);
  const { access_token } = await call<{ access_token: string }>('/mock/sealing_token', signal, { fact: request.fact });
  const { tokens } = await call<{ tokens: string[] }>('/api/sealed_facts/seals', signal, request, access_token);
  if (!Array.isArray(tokens) || tokens.some((token) => typeof token !== 'string')) throw new Error('Unreadable answer');
  return { trust, tokens };
}
