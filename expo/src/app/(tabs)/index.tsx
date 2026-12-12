import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FullCard } from '../../components/cards';
import { Avatar, Button } from '../../components/glass';
import { Screen } from '../../components/screen';
import { PeekStack } from '../../components/stack';
import { Txt } from '../../components/ui';
import { ALL_CARDS, heldFor } from '../../data';
import { useFrame } from '../../frame';
import { usePersona, useWallet } from '../../store';
import { C, onDenim, type } from '../../theme';

// Everything on the wallet that is not the stack of tucked cards, in points: the top bar, title, the full card,
// the pocket and the tab bar. What is left decides how much of each tucked card can show.
const FIXED = 568;

export default function Wallet() {
  const person = usePersona();
  const { opening, delegates, order, children, verified } = useWallet();
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  // The cards this person holds now. A card that has been added is in the store's order.
  const ids = ALL_CARDS.filter((c) => order.includes(c));
  const count = ids.length;

  // The opening plays again when the person changes, a card is added or a replay is asked for, but only once the
  // wallet is back in view. A new card comes up out of the pocket with the rest.
  const want = `${person.id}-${opening}-${count}-${verified}`;
  const [playing, setPlaying] = useState(want);
  useFocusEffect(useCallback(() => setPlaying(want), [want]));

  // Every card counts: the one on top, the tucked ones, and the ones held for a child.
  const held = heldFor(children);
  const kids = children.length === 1 ? 'child' : 'children';
  // The line has to fit on one row, so it says less about each thing when there is more to say.
  const summary = [`${1 + count + held} cards`, held ? `${held} ${delegates.length ? 'for' : 'held for'} your ${kids}` : null, delegates.length ? `${delegates.length} acting for you` : null, held || delegates.length ? null : 'last checked today'].filter(Boolean).join(' · ');

  const room = frame.height - Math.max(insets.top, 10) - Math.max(insets.bottom, 14) - FIXED - 12;
  // On a short screen the full card loses its row of details and the count line goes, which frees 100 points.
  const slots = Math.max(1, count);
  const compact = room / slots < 30;
  const step = Math.round(Math.max(28, Math.min(48, (room + (compact ? 100 : 0)) / slots)));

  // Someone with no Social Security number is signed in and nothing more. Their card has no seal, and the one
  // thing to do is verify.
  if (!verified) {
    return (
      <Screen
        key={playing}
        title="Wallet"
        tabs
        right={<Avatar initials={person.initials} onPress={() => router.push('/account')} />}
        card={<FullCard arrive="drop" delay={140} bare tilt="free" onPress={() => router.push('/itin')} pressLabel="Signed in, not verified. Verify without a Social Security number." bg={C.silver} ink title="Signed in" label="Name" value={person.name} labelColor="#4A5568" fields={[['Identity', 'Not verified'], ['Taxpayer ID', 'ITIN'], ['SSN', 'None']]} />}
        actions={
          <>
            <Button primary label="Verify without an SSN" onPress={() => router.push('/itin')} />
            <Txt style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center' }]}>
              Signed in · agencies cannot rely on it yet
            </Txt>
          </>
        }
      />
    );
  }

  return (
    <Screen
      key={playing}
      title="Wallet"
      tabs
      right={<Avatar initials={person.initials} onPress={() => router.push('/account')} />}
      stack={<PeekStack key={ids.join()} ids={ids} step={step} />}
      card={<FullCard arrive="drop" delay={140} stamp quietStamp compact={compact} tilt="free" onPress={() => router.push('/person')} pressLabel="Verified person. Open the details." bg={C.cardWhite} ink stripe title="Verified person" label="Name" value={person.name} labelColor={C.ink2} fields={[['Assurance', 'IAL2'], ['Issued by', 'GSA'], ['Valid thru', '12 / 2031']]} />}
      actions={
        <>
          <Button label="Add a credential or relationship" icon="plus" onPress={() => router.push('/add')} />
          {compact ? null : (
            <Txt style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center' }]}>
              {summary}
            </Txt>
          )}
        </>
      }
    />
  );
}
