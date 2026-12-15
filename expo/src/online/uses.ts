// What a website can ask a mobile driver's license for, one use at a time, asking for no more than the use needs.
import { ID_PASS_DOCTYPE, ID_PASS_NAMESPACE, MDL_DOCTYPE, MDL_NAMESPACE, PHOTO_ID_DOCTYPE, PHOTO_ID_NAMESPACE, type ItemsRequest } from '../mdoc/types';

export type Use = 'age' | 'birth' | 'address';

export const USES: { id: Use; title: string; sub: string; elements: string[] }[] = [
  { id: 'age', title: 'Over 21', sub: 'Yes or no, and nothing else', elements: ['age_over_21'] },
  { id: 'birth', title: 'Name and birth date', sub: 'As on the license', elements: ['family_name', 'given_name', 'birth_date'] },
  { id: 'address', title: 'Name and address', sub: 'Street, city, state and ZIP', elements: ['family_name', 'given_name', 'resident_address', 'resident_city', 'resident_state', 'resident_postal_code'] },
];

/** The ItemsRequest (ISO 18013-5, 8.3.2.1.2.1) for a use. Nothing is kept, so intentToRetain is false throughout. */
export function itemsFor(use: Use): ItemsRequest {
  const found = USES.find((u) => u.id === use);
  if (!found) throw new Error(`Unknown use ${use}`);
  return { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: Object.fromEntries(found.elements.map((e) => [e, false])) } };
}

/** How each element reads on screen. */
const ON_AN_ID_PASS = ['family_name', 'given_name', 'birth_date', 'age_over_18', 'age_over_21'];

export function alternativesFor(use: Use): ItemsRequest[] {
  const license = itemsFor(use);
  const elements = license.nameSpaces[MDL_NAMESPACE];
  if (!Object.keys(elements).every((e) => ON_AN_ID_PASS.includes(e))) return [license];
  return [license, { docType: PHOTO_ID_DOCTYPE, nameSpaces: { [PHOTO_ID_NAMESPACE]: { ...elements } } }, { docType: ID_PASS_DOCTYPE, nameSpaces: { [ID_PASS_NAMESPACE]: { ...elements } } }];
}

export const LABELS: Record<string, string> = {
  age_over_21: 'Over 21',
  age_over_18: 'Over 18',
  family_name: 'Family name',
  given_name: 'Given name',
  birth_date: 'Birth date',
  resident_address: 'Street',
  resident_city: 'City',
  resident_state: 'State',
  resident_postal_code: 'ZIP code',
};

export function shown(value: unknown): string {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value instanceof Uint8Array) return `${value.length} bytes`;
  if (value === null || value === undefined) return 'Not given';
  return String(value);
}
