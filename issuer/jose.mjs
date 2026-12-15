import { b64u, sha256, text, unb64u, utf8 } from './bytes.mjs';

const P256 = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

export const publicJwk = ({ kty, crv, x, y }) => ({ kty, crv, x, y });

export async function makeKey({ extractable = false } = {}) {
  const pair = await crypto.subtle.generateKey(P256, extractable, ['sign', 'verify']);
  const jwk = publicJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey: pair.publicKey, jwk };
}

export const exportPrivate = (key) => crypto.subtle.exportKey('jwk', key);

export async function importPrivate(jwk) {
  const privateKey = await crypto.subtle.importKey('jwk', jwk, P256, false, ['sign']);
  const pub = publicJwk(jwk);
  return { privateKey, publicKey: await importPublic(pub), jwk: pub };
}

export function importPublic(jwk) {
  if (jwk?.kty !== 'EC' || jwk.crv !== 'P-256' || jwk.d) throw new Error('Only a public P-256 key is accepted');
  return crypto.subtle.importKey('jwk', publicJwk(jwk), P256, true, ['verify']);
}

export const sign = async (privateKey, bytes) => new Uint8Array(await crypto.subtle.sign(SIGN, privateKey, bytes));
export const verify = (publicKey, signature, bytes) => crypto.subtle.verify(SIGN, publicKey, signature, bytes);

export async function thumbprint(jwk) {
  const { crv, kty, x, y } = jwk;
  return b64u(await sha256(utf8(JSON.stringify({ crv, kty, x, y }))));
}

const part = (o) => b64u(utf8(JSON.stringify(o)));

export async function signJwt(header, payload, privateKey) {
  const input = `${part({ alg: 'ES256', ...header })}.${part(payload)}`;
  return `${input}.${b64u(await sign(privateKey, utf8(input)))}`;
}

export function readJwt(jwt) {
  const parts = String(jwt).split('.');
  if (parts.length !== 3) throw new Error('Not a signed JWT');
  let header;
  let payload;
  try {
    header = JSON.parse(text(unb64u(parts[0])));
    payload = JSON.parse(text(unb64u(parts[1])));
  } catch {
    throw new Error('The JWT does not decode');
  }
  if (header.alg !== 'ES256') throw new Error('Only ES256 is accepted');
  return { header, payload, input: utf8(`${parts[0]}.${parts[1]}`), signature: unb64u(parts[2]) };
}

export async function verifyJwt(jwt, jwk, { typ } = {}) {
  const read = readJwt(jwt);
  if (typ && read.header.typ !== typ) throw new Error(`Expected a JWT of type ${typ}`);
  if (!(await verify(await importPublic(jwk), read.signature, read.input))) throw new Error('The JWT signature does not verify');
  return read;
}
