import { fromBinary, hex, toBinary, type Bytes } from '../chip/bytes';
import { der, parse, readCertificate, readCrl, verifySignature, type Crl } from '../chip/sig';
import { certId, checkOcsp, ocspRequest, type Revocation } from './ocsp';
import { statusUrls } from './x509';

export type Http = (url: string, init: { method: 'GET' | 'POST'; body?: Bytes; type?: string }) => Promise<{ status: number; body: Bytes }>;

export type RevocationCache = { ocsp: Map<string, Revocation>; crl: Map<string, Crl> };
export const revocationCache = (): RevocationCache => ({ ocsp: new Map(), crl: new Map() });

export const MAX_CRL_BYTES = 8_000_000;

export function webHttp(timeout = 12_000, limit = MAX_CRL_BYTES): Http {
  return async (url, init) => {
    const res = await fetch(url, {
      method: init.method,
      body: init.body ? (init.body as unknown as BodyInit) : undefined,
      headers: init.type ? { 'Content-Type': init.type } : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    const length = Number(res.headers.get('content-length') ?? 0);
    if (length > limit) throw new Error(`The list is ${Math.round(length / 1e6)} MB, more than this check downloads`);
    const body = new Uint8Array(await res.arrayBuffer());
    if (body.length > limit) throw new Error('The list is larger than this check downloads');
    return { status: res.status, body };
  };
}

type Options = { http: Http; now?: Date; cache?: RevocationCache; random?: (n: number) => Bytes; clock?: () => number; only?: 'ocsp' | 'crl' };

const fresh = (r: { nextUpdate?: Date | null }, now: Date) => !!r.nextUpdate && r.nextUpdate >= now;

export async function checkRevocation(certificate: Bytes, issuer: Bytes, options: Options): Promise<Revocation> {
  const now = options.now ?? new Date();
  const clock = options.clock ?? Date.now;
  const node = parse(toBinary(certificate));
  const issuerNode = parse(toBinary(issuer));
  const urls = statusUrls(node);
  const ocsp = options.only === 'crl' ? [] : urls.ocsp;
  const crl = options.only === 'ocsp' ? [] : urls.crl;
  const key = hex(fromBinary(der(certId(node, issuerNode))));
  const cached = options.cache?.ocsp.get(key);
  if (cached && fresh(cached, now)) return { ...cached, ms: 0, detail: `${cached.detail} (answer kept until ${cached.nextUpdate!.toISOString()})` };
  const problems: string[] = [];
  for (const url of ocsp) {
    const nonce = options.random?.(16);
    const started = clock();
    try {
      const res = await options.http(url, { method: 'POST', body: ocspRequest(certificate, issuer, nonce), type: 'application/ocsp-request' });
      const ms = clock() - started;
      if (res.status !== 200) {
        problems.push(`${url} answered ${res.status}`);
        continue;
      }
      const answer = { ...checkOcsp(res.body, certificate, issuer, now, nonce), url, ms };
      if (answer.state === 'unreachable') {
        problems.push(`${url}: ${answer.detail}`);
        continue;
      }
      if (answer.state !== 'unknown') options.cache?.ocsp.set(key, answer);
      return answer;
    } catch (e) {
      problems.push(`${url}: ${e instanceof Error ? e.message : 'no answer'}`);
    }
  }
  const ca = readCertificate(issuerNode);
  const subject = readCertificate(node);
  for (const url of crl) {
    const started = clock();
    try {
      let list = options.cache?.crl.get(url);
      let ms = 0;
      if (!list || !fresh(list, now)) {
        const res = await options.http(url, { method: 'GET' });
        ms = clock() - started;
        if (res.status !== 200) {
          problems.push(`${url} answered ${res.status}`);
          continue;
        }
        list = readCrl(toBinary(res.body));
        if (list.issuer !== ca.subject || !verifySignature(ca.spki, list.algorithm, list.tbs, list.signature)) {
          problems.push(`${url}: the list is not signed by the issuing CA`);
          continue;
        }
        if (!fresh(list, now)) {
          problems.push(`${url}: the list is out of date`);
          continue;
        }
        options.cache?.crl.set(url, list);
      }
      const base = { via: 'crl' as const, url, ms, thisUpdate: list.thisUpdate, nextUpdate: list.nextUpdate ?? undefined };
      return list.revoked.has(subject.serial)
        ? { ...base, state: 'revoked', detail: 'The issuer’s list withdraws the certificate' }
        : { ...base, state: 'good', detail: `Not on the issuer’s list of ${list.revoked.size} withdrawn certificates` };
    } catch (e) {
      problems.push(`${url}: ${e instanceof Error ? e.message : 'no answer'}`);
    }
  }
  if (!ocsp.length && !crl.length) return { state: 'unreachable', detail: 'The certificate names no status service this check can reach' };
  return { state: 'unreachable', detail: problems.join('; ') };
}
