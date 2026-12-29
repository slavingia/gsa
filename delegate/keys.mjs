// Signing keys and signed statements with Web Crypto only, so the same file runs in Node and in a browser.

const subtle = globalThis.crypto.subtle;
const text = new TextEncoder();
const curve = { name: 'ECDSA', namedCurve: 'P-256' };

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function publicJwk({ kty, crv, x, y }) {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string' || unb64u(x).length !== 32 || unb64u(y).length !== 32) throw new Error('Not a P-256 public key');
  return { kty, crv, x, y };
}

export async function makeSigningKey() {
  const pair = await subtle.generateKey(curve, true, ['sign', 'verify']);
  return { privateJwk: await subtle.exportKey('jwk', pair.privateKey), jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

/** The ES256 signature of some text, in the form a JWT carries. */
export async function signText(data, privateJwk) {
  const key = await subtle.importKey('jwk', privateJwk, curve, false, ['sign']);
  return b64u(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(data)));
}

/** Whether `signature` is that signature of `data` under a public key. Anything malformed is simply not it. */
export async function checkText(data, signature, jwk) {
  try {
    const key = await subtle.importKey('jwk', publicJwk(jwk), curve, false, ['verify']);
    return await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(signature), text.encode(data));
  } catch {
    return false;
  }
}

export async function signJwt(claims, privateJwk, typ = 'JWT') {
  const head = b64u(text.encode(JSON.stringify({ alg: 'ES256', typ })));
  const body = b64u(text.encode(JSON.stringify(claims)));
  return `${head}.${body}.${await signText(`${head}.${body}`, privateJwk)}`;
}

/**
 * Reads a statement Login with America signed: an appointment for an agency's file, or proof that a representative is acting now.
 * It throws unless the signature is Login with America's, the statement is of the kind expected, it is addressed to this agency and it has not expired.
 */
export async function readStatement(token, { jwk, audience, typ, now = Date.now() }) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('Not a signed statement');
  const head = JSON.parse(new TextDecoder().decode(unb64u(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  if (head.alg !== 'ES256') throw new Error('Signed with something other than ES256');
  if (typ && head.typ !== typ) throw new Error(`This is a ${head.typ}, not a ${typ}`);
  const key = await subtle.importKey('jwk', publicJwk(jwk), curve, false, ['verify']);
  if (!(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(parts[2]), text.encode(`${parts[0]}.${parts[1]}`)))) throw new Error('Not signed by Login with America’s key');
  if (audience && claims.aud !== audience) throw new Error('Addressed to another agency');
  if (typeof claims.exp === 'number' && claims.exp * 1000 <= now) throw new Error('Expired');
  return claims;
}
