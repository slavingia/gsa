import { b64, b64u, unb64, unb64u } from './bytes.mjs';
import { readJwt, signJwt, verifyJwt } from './jose.mjs';
import { verifyChain } from './x509.mjs';

async function pipe(bytes, stream) {
  const writer = stream.writable.getWriter();
  writer.write(bytes);
  writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

const deflate = (bytes) => pipe(bytes, new CompressionStream('deflate'));
const inflate = (bytes) => pipe(bytes, new DecompressionStream('deflate'));

export const STATUS_LIST = 'statuslist+jwt';

export async function makeStatusList({ uri, revoked, size, signer, now = new Date(), ttl = 300 }) {
  const bits = new Uint8Array(Math.ceil(size / 8));
  for (const idx of revoked) bits[idx >> 3] |= 1 << (idx & 7);
  const iat = Math.floor(now.getTime() / 1000);
  return signJwt({ typ: STATUS_LIST, x5c: signer.chain.map(b64) }, { sub: uri, iat, exp: iat + 86400, ttl, status_list: { bits: 1, lst: b64u(await deflate(bits)) } }, signer.privateKey);
}

export async function readStatus(jwt, { uri, idx, roots, now = new Date() }) {
  const { header, payload } = readJwt(jwt);
  if (header.typ !== STATUS_LIST) throw new Error('Not a status list');
  const trust = await verifyChain((header.x5c ?? []).map(unb64), roots, now);
  await verifyJwt(jwt, trust.jwk);
  if (payload.sub !== uri) throw new Error('The status list is for another address');
  if (payload.exp !== undefined && Math.floor(now.getTime() / 1000) > payload.exp) throw new Error('The status list has expired');
  if (payload.status_list?.bits !== 1) throw new Error('Unsupported status list');
  const bits = await inflate(unb64u(payload.status_list.lst));
  if (idx >> 3 >= bits.length) throw new Error('The credential is not on this status list');
  return (bits[idx >> 3] >> (idx & 7)) & 1 ? 'revoked' : 'valid';
}
