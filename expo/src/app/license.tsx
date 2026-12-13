import { router } from 'expo-router';

import { DiscloseScreen, type Mode } from '../components/disclose';
import { chevron, Heading, Row, Sheet } from '../components/ui';
import { cardholder } from '../data';
import { usePersona, useWallet } from '../store';

const MODES: Mode[] = [
  {
    label: 'Age',
    what: 'Over 21',
    shown: 'Yes or no, photo',
    lead: 'They see your age check and photo only.',
    rows: [
      { title: 'Over 21', sub: 'Worked out from your birth date', says: 'Yes' },
      { title: 'Your photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'Birth date and address', sub: 'Stay in your wallet', says: 'Hidden' },
    ],
    facts: () => [['Over 21', 'Yes']],
    kept: 'birth date, address, license number',
  },
  {
    label: 'Driving',
    what: 'Licensed to drive',
    shown: 'Class, name, photo',
    lead: 'The rental desk never learns where you live.',
    rows: [
      { title: 'Licensed to drive', sub: 'Class D · checked with the DMV today', says: 'Yes' },
      { title: 'Your name and photo', sub: 'As on the card', says: 'Shown' },
      { title: 'Your address', sub: 'Stays in your wallet', says: 'Hidden' },
    ],
    facts: (p) => [['Licensed to drive', 'Yes'], ['Class', 'D'], ['Name', cardholder('license', p)]],
    kept: 'address, birth date, license number',
  },
  {
    label: 'Whole card',
    what: 'Driver’s license',
    shown: 'Everything on the card',
    all: true,
    lead: 'For the times a checker needs the whole card.',
    rows: [
      { title: 'Name, photo and birth date', sub: 'As on the card', says: 'Shown' },
      { title: 'Address', sub: 'As on the card, even if you have moved', says: 'Shown' },
      { title: 'License number and class', sub: 'As on the card', says: 'Shown' },
    ],
    facts: (p) => [['Name', cardholder('license', p)], ['Date of birth', p.born], ['Address', p.identity.idAddress], ['License', 'Class D · 000 000 000'], ['Valid through', '06 / 2030']],
  },
];

/**
 * The driver's license. Most people who ask to see one want a single fact from it: that you are old enough,
 * or that you may drive. The wallet can answer just that.
 */
export default function License() {
  const person = usePersona();
  const { address } = useWallet();
  const moved = address.current !== person.identity.idAddress;
  return (
    <DiscloseScreen id="license" title="Driver’s license" by="the State DMV" modes={MODES} ask="rental">
      <Heading>On this card</Heading>
      <Sheet>
        <Row first minHeight={58} title={person.identity.idAddress} sub={moved ? 'On the card · not where you live now' : 'The address on the card'} right={chevron} onPress={() => router.push('/person')} />
      </Sheet>
    </DiscloseScreen>
  );
}
