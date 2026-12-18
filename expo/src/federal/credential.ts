import { unhex } from '../chip/bytes';
import type { TrustList } from '../mdoc/types';
import { SAMPLE_FEDERAL_ISSUER } from './sample-keys';

export const FEDERAL_DOCTYPE = 'gov.login.concept.federal-id.1';
export const FEDERAL_NAMESPACE = 'gov.login.concept.federal-id.1';
export const STATUS_URI = 'https://status.sample.invalid/federal-id/1';

export type Level = 'card' | 'card_and_pin';

export type FederalClaims = {
  holds_valid_card: true;
  card_type: 'PIV' | 'CAC';
  federal_employee: boolean;
  uniformed_service: boolean;
  affiliation: string;
  agency: string;
  agency_code: string;
  card_expiry: string;
  read_on: string;
  verification: Level;
  name_matches_card: boolean;
  given_name: string;
  family_name: string;
};

export const FEDERAL_TRUST: TrustList = { source: 'sample', anchors: [{ certificate: unhex(SAMPLE_FEDERAL_ISSUER.root), name: SAMPLE_FEDERAL_ISSUER.name, country: 'US' }] };

export const HANDOVER = 'LoginGovShow1';

export function sameName(onCard: string, given: string, family: string): boolean {
  const words = onCard.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  return [given, family].every((part) => part.toUpperCase().split(/[^A-Z]+/).filter(Boolean).every((w) => words.includes(w)));
}
