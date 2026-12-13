import { router } from 'expo-router';

import { DiscloseScreen, type Mode } from '../components/disclose';
import { chevron, IconTile, Note, Row, Sheet } from '../components/ui';

const MODES: Mode[] = [
  {
    label: 'Citizenship',
    what: 'U.S. citizen',
    shown: 'Yes or no, photo',
    lead: 'They see your citizenship and photo only.',
    rows: [
      { title: 'U.S. citizen', sub: 'Checked with the State Department today', says: 'Yes' },
      { title: 'Your photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'Passport number', sub: 'Stays in your wallet', says: 'Hidden' },
    ],
    facts: () => [['U.S. citizen', 'Yes']],
    kept: 'passport number, birth date',
  },
  {
    label: 'Identity',
    what: 'Passport holder',
    shown: 'Name, photo, birth date',
    lead: 'Name, face and birth date. No passport number.',
    rows: [
      { title: 'Your name and photo', sub: 'As on the passport', says: 'Shown' },
      { title: 'Date of birth', sub: 'As on the passport', says: 'Shown' },
      { title: 'Passport number', sub: 'Stays in your wallet', says: 'Hidden' },
    ],
    facts: (p) => [['Name', p.name], ['Date of birth', p.born]],
    kept: 'passport number',
  },
  {
    label: 'Whole page',
    what: 'U.S. passport',
    shown: 'The whole photo page',
    all: true,
    lead: 'They see the whole photo page.',
    rows: [
      { title: 'Name, photo and birth date', sub: 'As on the passport', says: 'Shown' },
      { title: 'Nationality', sub: 'United States of America', says: 'Shown' },
      { title: 'Passport number and expiry', sub: 'As on the passport', says: 'Shown' },
    ],
    facts: (p) => [['Name', p.name], ['Date of birth', p.born], ['Nationality', 'United States of America'], ['Passport', p.passport.number], ['Valid through', p.passport.expires]],
  },
];

/** The passport. It can answer one question, such as whether you are a citizen, or hand over its whole photo page. */
export default function Passport() {
  return (
    <DiscloseScreen id="passport" title="U.S. Passport" by="the Department of State" modes={MODES} ask="trip">
      <Sheet mt={6}>
        <Row first minHeight={58} left={<IconTile name="plane" />} title="Coming home" sub="A sample declaration before arrival" right={chevron} onPress={() => router.push('/arrival')} />
      </Sheet>
      <Note>Valid through March 2033. The wallet would remind you a year before it expires.</Note>
    </DiscloseScreen>
  );
}
