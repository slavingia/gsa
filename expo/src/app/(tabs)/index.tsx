import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FullCard } from '../../components/cards';
import { Avatar, Button } from '../../components/glass';
import { Screen } from '../../components/screen';
import { PeekStack } from '../../components/stack';
import { Txt } from '../../components/ui';
import { ALL_CARDS, heldFor } from '../../data';
import { useFrame, useShort } from '../../frame';
import { useAnswer, useDelegates, usePersona, useWallet } from '../../store';
import { C, onDenim, type } from '../../theme';

export default function Wallet() {
  const person = usePersona();
  const delegates = useDelegates();
  const { opening, order, children } = useWallet();
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  // The cards this person holds now. A card that has been added is in the store's order.
  const ids = ALL_CARDS.filter((c) => order.includes(c));
  const count = ids.length;

  // The opening plays again when the person changes, a card is added or a replay is asked for, but only once the
  // wallet is back in view. A new card comes up out of the pocket with the rest.
  const want = `${person.id}-${opening}-${count}`;
  const [playing, setPlaying] = useState(want);
  useFocusEffect(useCallback(() => setPlaying(want), [want]));

  // Every card counts: the one on top, the tucked ones, and the ones held for a child.
  const held = heldFor(children, useAnswer('claim') === 'Shared');
  const kids = children.length === 1 ? 'child' : 'children';
  // The line has to fit on one row, so it says less about each thing when there is more to say.
  const summary = [`${1 + count + held} cards`, held ? `${held} ${delegates.length ? 'for' : 'held for'} your ${kids}` : null, delegates.length ? `${delegates.length} acting for you` : null, held || delegates.length ? null : 'last checked today'].filter(Boolean).join(' · ');

  const short = useShort();
  const usable = frame.height - Math.max(insets.top, 10) - Math.max(insets.bottom, 14);
  const header = 78 + (short ? 8 : 54);
  const pocket = 91;
  const tabs = 79;
  const space = usable - header - pocket - tabs - 18;
  const showCount = !short || space >= 148 + 28 + count * 40;
  const room = space - (showCount ? 28 : 0);
  const height = Math.max(short ? 120 : 184, Math.min(220, room - count * 44));
  const step = Math.max(28, Math.min(48, Math.floor((room - height) / count)));

  return (
    <Screen
      key={playing}
      title="Wallet"
      tabs
      right={<Avatar initials={person.initials} onPress={() => router.push('/account')} />}
      stack={<PeekStack key={ids.join()} ids={ids} step={step} />}
      card={<FullCard arrive="drop" delay={140} stamp quietStamp compact={height < 156} height={height} tilt="free" onPress={() => router.push('/person')} pressLabel="Verified person. Open the details." bg={C.cardWhite} ink stripe title="Verified person" label="Name" value={person.name} labelColor={C.ink2} fields={[['Assurance', 'IAL2'], ['Issued by', 'GSA'], ['Valid thru', '12 / 2031']]} />}
      actions={
        <>
          <Button label="Add a credential or relationship" icon="plus" onPress={() => router.push('/add')} />
          {!showCount ? null : (
            <Txt style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center' }]}>
              {summary}
            </Txt>
          )}
        </>
      }
    />
  );
}
