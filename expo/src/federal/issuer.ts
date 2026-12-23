import { sha256 } from '@noble/hashes/sha2.js';

import { ascii, concat, same, unhex, type Bytes } from '../chip/bytes';
import { encode, Tagged } from '../mdoc/cbor';
import { coseKey, signSign1 } from '../mdoc/cose';
import type { PinRead, PivRead } from '../piv/card';
import { checkPiv, issuerOf, type PivResult, type TrustRoot } from '../piv/check';
import type { Revocation } from '../piv/ocsp';
import { checkRevocation, type Http } from '../piv/revocation';
import { FEDERAL_DOCTYPE, FEDERAL_NAMESPACE, sameName, STATUS_URI, type FederalClaims } from './credential';
import { SAMPLE_FEDERAL_ISSUER } from './sample-keys';
import { statusToken } from './status';

export type Refusal = 'challenge' | 'card' | 'revoked' | 'unreachable' | 'name';

export class Refused extends Error {
  constructor(public why: Refusal, public result?: PivResult) {
    super(`The issuer refused: ${why}`);
  }
}

export type Issued = {
  issuerAuth: unknown[];
  items: Record<string, Tagged>;
  claims: FederalClaims;
  validUntil: Date;
  index: number;
  result: PivResult;
};

type Record_ = { card: Bytes; auth?: Bytes; expires: string; revoked?: Date };

const DAY = 86_400_000;
const tdate = (d: Date) => new Tagged(0, d.toISOString().replace(/\.\d{3}Z$/, 'Z'));

export const issuanceChallenge = (nonce: Bytes, devicePoint: Bytes) => sha256(concat(ascii('federal-id issuance'), nonce, devicePoint));

export class SampleIssuer {
  private nonces = new Set<string>();
  private records: Record_[] = [];
  private revoked = new Set<number>();

  constructor(private trust: TrustRoot[], private http: Http, private random: (n: number) => Bytes) {}

  nonce(): Bytes {
    const n = this.random(16);
    this.nonces.add(n.join());
    return n;
  }

  private ask(certificate: Bytes, now: Date): Promise<Revocation> {
    const issuer = issuerOf(certificate, this.trust, now);
    if (!issuer) return Promise.resolve({ state: 'unreachable', detail: 'No trusted issuer to ask' });
    return checkRevocation(certificate, issuer, { http: this.http, now, random: this.random });
  }

  async issue(request: { nonce: Bytes; devicePoint: Bytes; read: PivRead; pin?: PinRead; person: { given: string; family: string }; cardType: 'PIV' | 'CAC' }, now = new Date()): Promise<Issued> {
    const { nonce, devicePoint, read, pin, person } = request;
    if (!this.nonces.delete(nonce.join())) throw new Refused('challenge');
    const expected = issuanceChallenge(nonce, devicePoint);
    if (!same(read.challenge, expected) || (pin && !same(pin.challenge, expected))) throw new Refused('challenge');
    const revocation = await this.ask(read.certificate, now);
    const pinRevocation = pin ? await this.ask(pin.certificate, now) : undefined;
    const result = checkPiv(read, this.trust, now, { revocation, pin, pinRevocation });
    if (revocation.state === 'revoked' || pinRevocation?.state === 'revoked') throw new Refused('revoked', result);
    if (!result.ok) throw new Refused('card', result);
    if (!result.verified) throw new Refused(revocation.state === 'unreachable' || pinRevocation?.state === 'unreachable' ? 'unreachable' : 'card', result);
    if (pin && !(result.holder && sameName(result.holder, person.given, person.family))) throw new Refused('name', result);
    if (!result.cardExpires || !result.agencyCode || !result.affiliation) throw new Refused('card', result);

    const claims: FederalClaims = {
      holds_valid_card: true,
      card_type: request.cardType,
      federal_employee: ['Employee', 'Civil', 'Executive staff'].includes(result.affiliation),
      uniformed_service: result.affiliation === 'Uniformed service',
      affiliation: result.affiliation,
      agency: result.agency ?? result.organization,
      agency_code: result.agencyCode,
      card_expiry: result.cardExpires,
      read_on: now.toISOString().slice(0, 10),
      verification: pin ? 'card_and_pin' : 'card',
      name_matches_card: !!pin,
      given_name: person.given,
      family_name: person.family,
    };
    const index = this.records.length;
    this.records.push({ card: read.certificate, auth: pin?.certificate, expires: result.cardExpires });
    const items: Record<string, Tagged> = {};
    const digests = new Map<number, Uint8Array>();
    Object.entries(claims).forEach(([id, value], i) => {
      const element = id === 'card_expiry' || id === 'read_on' ? new Tagged(1004, value) : value;
      const item = new Tagged(24, encode(new Map<string, unknown>([['digestID', i], ['random', this.random(16)], ['elementIdentifier', id], ['elementValue', element]])));
      items[id] = item;
      digests.set(i, sha256(encode(item)));
    });
    const signed = new Date(Math.floor(now.getTime() / 1000) * 1000);
    const cardEnds = new Date(`${result.cardExpires}T23:59:59Z`);
    const validUntil = new Date(Math.min(signed.getTime() + 30 * DAY, cardEnds.getTime(), new Date(`${result.certificateExpires}T00:00:00Z`).getTime()));
    const mso = new Map<string, unknown>([
      ['version', '1.0'],
      ['digestAlgorithm', 'SHA-256'],
      ['valueDigests', new Map([[FEDERAL_NAMESPACE, digests]])],
      ['deviceKeyInfo', new Map([['deviceKey', coseKey(devicePoint)]])],
      ['docType', FEDERAL_DOCTYPE],
      ['validityInfo', new Map([['signed', tdate(signed)], ['validFrom', tdate(signed)], ['validUntil', tdate(validUntil)]])],
      ['status', new Map([['status_list', new Map<string, unknown>([['idx', index], ['uri', STATUS_URI]])]])],
    ]);
    const issuerAuth = signSign1(unhex(SAMPLE_FEDERAL_ISSUER.signerKey), encode(new Tagged(24, encode(mso))), new Map([[33, unhex(SAMPLE_FEDERAL_ISSUER.signer)]]));
    return { issuerAuth, items, claims, validUntil, index, result };
  }

  /** Asks each card's issuer again and withdraws the credentials of cards that were revoked or have expired. */
  async refresh(now = new Date()): Promise<void> {
    for (const [index, record] of this.records.entries()) {
      if (this.revoked.has(index)) continue;
      if (new Date(`${record.expires}T23:59:59Z`) < now) {
        this.revoked.add(index);
        continue;
      }
      for (const certificate of [record.card, record.auth]) {
        if (!certificate) continue;
        const answer = await this.ask(certificate, now);
        if (answer.state === 'revoked') {
          record.revoked = answer.revokedAt ?? now;
          this.revoked.add(index);
        }
      }
    }
  }

  revokedOn(index: number): Date | undefined {
    return this.records[index]?.revoked;
  }

  statusList(now = new Date()): Uint8Array {
    return statusToken({ uri: STATUS_URI, revoked: this.revoked, size: Math.max(1024, this.records.length), now, ttl: 3600, signerKey: unhex(SAMPLE_FEDERAL_ISSUER.signerKey), signer: unhex(SAMPLE_FEDERAL_ISSUER.signer) });
  }
}
