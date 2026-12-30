import { router } from 'expo-router';

import { DiscloseScreen, type Mode } from '../../src/components/disclose';
import { Note } from '../../src/components/ui';
import { cardholder } from '../../src/data';
import { usePersona } from '../../src/store';

const compare = () => router.push('/person');

const MODES: Mode[] = [
  {
    label: 'Age',
    what: 'Over 21',
    shown: 'Yes or no, photo',
    lead: 'They see your age check and photo only.',
    rows: [
      { title: 'Over 21', sub: 'Worked out from your birth date', says: 'Yes' },
      { title: 'Your photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'Birth date and address', sub: 'Compare addresses', says: 'Hidden', onPress: compare },
    ],
    facts: () => [['Over 21', 'Yes']],
    kept: 'birth date, address, license number',
  },
  {
    label: 'Driving',
    what: 'Licensed to drive',
    shown: 'Class, name, photo',
    lead: 'Your home address stays in your wallet.',
    rows: [
      { title: 'Licensed to drive', sub: (p) => `Class ${p.license.category} · checked with ${p.license.issuer}`, says: 'Yes' },
      { title: 'Your name and photo', sub: 'As on the card', says: 'Shown' },
      { title: 'Address on license', sub: 'Compare addresses', says: 'Hidden', onPress: compare },
    ],
    facts: (p) => [['Licensed to drive', 'Yes'], ['Class', p.license.category], ['Name', cardholder('license', p)]],
    kept: 'address, birth date, license number',
  },
  {
    label: 'Whole card',
    what: 'Driver’s license',
    shown: 'Everything on the card',
    all: true,
    lead: 'They see the address printed on your license.',
    rows: [
      { title: 'Name, photo and birth date', sub: 'As on the card', says: 'Shown' },
      { title: 'Address on license', sub: (p) => p.identity.idAddress, says: 'Shown', onPress: compare },
      { title: 'License number and class', sub: 'As on the card', says: 'Shown' },
    ],
    facts: (p) => [['Name', cardholder('license', p)], ['Date of birth', p.born], ['Address', p.identity.idAddress], ['License', `Class ${p.license.category} · ${p.license.number}`], ['Valid through', p.license.expires]],
  },
];

/**
 * The driver's license. Most people who ask to see one want a single fact from it: that you are old enough,
 * or that you may drive. The wallet can answer just that.
 */
export default function License() {
  const person = usePersona();
  const { state } = person.license;
  const note = `${state} issued this license. Only ${state} can replace or revoke it.${person.id === 'jordan' ? ' Your Utah digital identity stays in your phone’s wallet.' : person.walletId === 'license' ? ' The mobile license stays in your phone’s wallet too.' : ''}`;
  return <DiscloseScreen id="license" title="Driver’s license" by={person.license.agency} modes={MODES} ask="rental" after={<Note>{note}</Note>} />;
}
