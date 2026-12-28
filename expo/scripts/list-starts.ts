// Prints what the phone page needs to know about each start: the app it opens in and, for a start that has one, the
// computer on the desk beside the phone. scripts/export-prototype.mjs writes it to prototype/starts.json.
import { PERSONAS } from '../src/data';
import { ALIASES, SCENARIOS } from '../src/scenarios';

const starts = SCENARIOS.map(({ id, app, person, verified, title, computer }) => {
  const { name, initials, identity } = PERSONAS[person];
  // About where the computer is: the town in the person’s own address, as a sign-in page would guess it from the network.
  const near = identity.currentAddress.split(', ').slice(-2).join(', ').replace(/ \d{5}$/, '');
  return { id, app, person, verified, title, ...(computer ? { computer: { site: computer, name, initials, browser: 'Safari on a Mac', near } } : {}) };
});

console.log(JSON.stringify({ starts, aliases: ALIASES }));
