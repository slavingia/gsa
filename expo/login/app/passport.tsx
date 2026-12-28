import { router } from 'expo-router';
import { View } from 'react-native';

import { DiscloseScreen, type Mode } from '../../src/components/disclose';
import { Button } from '../../src/components/glass';
import { chevron, IconTile, Row, Sheet, Txt } from '../../src/components/ui';
import { useFrame } from '../../src/frame';
import { useAnswer, usePersona, useWallet } from '../../src/store';
import { C, onDenim, type } from '../../src/theme';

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
  const trip = usePersona().asks.find((request) => request.id === 'trip');
  const answer = useAnswer('trip');
  const sent = useWallet().log.some((entry) => entry.id === 'arrival');
  const wide = useFrame().width >= 370;
  const home = () => router.push('/arrival');
  return (
    <DiscloseScreen id="passport" title="U.S. Passport" by="the Department of State" modes={MODES}>
      {trip ? (
        <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 20, marginTop: 6 }}>
          {answer ? (
            <View accessibilityLiveRegion="polite" style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <Txt style={[type(15, 20, 700, '#FFFFFF'), onDenim]}>{answer === 'Declined' ? 'Check-in declined' : 'Checked in'}</Txt>
              <Txt style={[type(13, 18, 400, C.soft), onDenim]}>{answer === 'Declined' ? 'Nothing shared.' : 'You answered today.'}</Txt>
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <Button icon={wide ? trip.icon : undefined} label={trip.title} onPress={() => router.push('/trip')} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Button icon={wide ? 'plane' : undefined} label={sent ? 'At the airport' : 'Coming home'} onPress={home} />
          </View>
        </View>
      ) : (
        <Sheet mt={6}>
          <Row first minHeight={58} left={<IconTile name="plane" />} title="Coming home" sub={sent ? 'View arrival instructions' : 'Review your declaration'} right={chevron} onPress={home} />
        </Sheet>
      )}
    </DiscloseScreen>
  );
}
