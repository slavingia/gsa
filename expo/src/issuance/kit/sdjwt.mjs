import { b64, b64u, random, sha256, text, unb64, unb64u, utf8 } from './bytes.mjs';
import { readJwt, signJwt, verifyJwt } from './jose.mjs';
import { verifyChain } from './x509.mjs';

export const SD_JWT = 'dc+sd-jwt';

const digest = async (disclosure) => b64u(await sha256(utf8(disclosure)));

export async function issueSdJwt({ claims, selective = {}, holderJwk, signer, kid }) {
  const disclosures = [];
  for (const [name, value] of Object.entries(selective)) disclosures.push(b64u(utf8(JSON.stringify([b64u(random(16)), name, value]))));
  const hashes = await Promise.all(disclosures.map(digest));
  const payload = { ...claims, _sd: hashes.slice().sort(), _sd_alg: 'sha-256', ...(holderJwk ? { cnf: { jwk: holderJwk } } : {}) };
  const jwt = await signJwt({ typ: SD_JWT, x5c: signer.chain.map(b64), ...(kid ? { kid } : {}) }, payload, signer.privateKey);
  return `${jwt}~${disclosures.map((d) => `${d}~`).join('')}`;
}

export function splitSdJwt(sdjwt) {
  const parts = String(sdjwt).split('~');
  if (parts.length < 2) throw new Error('Not an SD-JWT');
  const binding = parts.pop();
  return { jwt: parts[0], disclosures: parts.slice(1), binding };
}

export async function verifySdJwt(sdjwt, { roots, now = new Date(), audience, nonce, requireBinding = false } = {}) {
  const { jwt, disclosures, binding } = splitSdJwt(sdjwt);
  const { header, payload } = readJwt(jwt);
  if (header.typ !== SD_JWT) throw new Error('Not an SD-JWT credential');
  if (!Array.isArray(header.x5c) || !header.x5c.length) throw new Error('The credential names no certificate');
  const trust = await verifyChain(header.x5c.map(unb64), roots, now);
  await verifyJwt(jwt, trust.jwk);
  const seconds = Math.floor(now.getTime() / 1000);
  if (payload.exp !== undefined && seconds > payload.exp) throw new Error('The credential has expired');
  if (payload.nbf !== undefined && seconds < payload.nbf) throw new Error('The credential is not valid yet');
  if (payload._sd_alg && payload._sd_alg !== 'sha-256') throw new Error('Unsupported digest');
  const listed = new Set(payload._sd ?? []);
  const { _sd, _sd_alg, ...claims } = payload;
  const shown = [];
  for (const disclosure of disclosures) {
    if (!listed.delete(await digest(disclosure))) throw new Error('A disclosure does not belong to this credential');
    const [, name, value] = JSON.parse(text(unb64u(disclosure)));
    if (name in claims || name === '_sd' || name === '...') throw new Error('A disclosure repeats a claim');
    claims[name] = value;
    shown.push(name);
  }
  let bound = false;
  if (binding) {
    if (!claims.cnf?.jwk) throw new Error('The credential is not bound to a key');
    const kb = await verifyJwt(binding, claims.cnf.jwk, { typ: 'kb+jwt' });
    const presented = `${jwt}~${disclosures.map((d) => `${d}~`).join('')}`;
    if (kb.payload.sd_hash !== (await digest(presented))) throw new Error('The key binding covers a different presentation');
    if (audience && kb.payload.aud !== audience) throw new Error('The presentation was made for someone else');
    if (nonce && kb.payload.nonce !== nonce) throw new Error('The presentation answers a different request');
    if (Math.abs(seconds - kb.payload.iat) > 300) throw new Error('The presentation is not fresh');
    bound = true;
  } else if (requireBinding) throw new Error('The presentation is not bound to the holder’s key');
  return { claims, shown, hidden: listed.size, holderJwk: claims.cnf?.jwk, issuer: trust.subject, root: trust.root, bound };
}

export async function presentSdJwt(sdjwt, names, { audience, nonce, privateKey, now = new Date() }) {
  const { jwt, disclosures } = splitSdJwt(sdjwt);
  const kept = disclosures.filter((d) => names.includes(JSON.parse(text(unb64u(d)))[1]));
  const presented = `${jwt}~${kept.map((d) => `${d}~`).join('')}`;
  const kb = await signJwt({ typ: 'kb+jwt' }, { iat: Math.floor(now.getTime() / 1000), aud: audience, nonce, sd_hash: await digest(presented) }, privateKey);
  return presented + kb;
}
