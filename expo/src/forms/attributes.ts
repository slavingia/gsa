import type { AttributeId, Element } from './schema.mjs';

export type Proved = { value: string; source: string; issuer?: string };
export type Held = Partial<Record<AttributeId, Proved>>;

export function proofFor(element: Element, held: Held) {
  if (!element.fill) return undefined;
  const proof = held[element.fill.attribute];
  return proof && (!element.fill.issuer || proof.issuer === element.fill.issuer) ? proof : undefined;
}

const NEEDS: Record<AttributeId, string> = {
  name: 'a legal name',
  birth_date: 'a date of birth',
  'address.home': 'a home address',
  'ssn.record': 'a Social Security record',
  'identity.document': 'a passport or a driver’s license',
  'license.number': 'a driver’s license',
  'veteran.status': 'veteran status',
};

export function needed(element: Element) {
  const { attribute, issuer } = element.fill!;
  return attribute === 'license.number' && issuer ? `a ${issuer} driver’s license` : NEEDS[attribute];
}
