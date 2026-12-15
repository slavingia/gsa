import { usePersona, useWallet } from '../store';
import type { Held } from './attributes';

export function useHeld(): Held {
  const person = usePersona();
  const { order, address } = useWallet();
  const held: Held = {
    name: { value: person.name, source: `Matches ${person.identity.nameSource ?? 'Social Security'}` },
    birth_date: { value: person.born, source: 'From your verified identity' },
    'address.home': { value: address.current, source: 'Confirmed in your wallet' },
  };
  if (!person.itin) held['ssn.record'] = { value: 'Matched by Login.gov', source: 'Your number stays with Social Security' };
  if (order.includes('passport')) held['identity.document'] = { value: `U.S. passport, expires ${person.passport.expires}`, source: 'From the State Department' };
  else if (order.includes('license')) held['identity.document'] = { value: `${person.license.state} driver’s license, expires ${person.license.expires}`, source: `From ${person.license.agency}` };
  if (order.includes('license')) held['license.number'] = { value: person.license.number, source: `From ${person.license.agency}`, issuer: person.license.state };
  if (order.includes('veteran')) held['veteran.status'] = { value: 'Veteran', source: 'From the Department of Veterans Affairs' };
  return held;
}
