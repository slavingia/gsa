import { router } from 'expo-router';
import { useMemo } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskDock } from '../../../src/components/ask-dock';
import { geometry, SEAT, standing } from '../../../src/components/faces/geometry';
import { FloatButton, Glass } from '../../../src/components/glass';
import { Tap } from '../../../src/components/motion';
import { Screen, tabRoom } from '../../../src/components/screen';
import { PeekStack, pileStep } from '../../../src/components/stack';
import { Icon, IconTile, Row, Sheet } from '../../../src/components/ui';
import { accountOf, pileOf, type CardId } from '../../../src/data';
import { useFrame, useShort } from '../../../src/frame';
import { look } from '../../../src/look';
import { usePlaying } from '../../../src/screens/playing';
import { useWallet } from '../../../src/store';
import { sampleMark, verificationStart } from '../../../src/verifier/channel';

/**
 * The wallet: every ID and card the person holds, and a card for each child's Trump Account, tucked one behind
 * another with the one in front whole. The pile runs on under the glass at the bottom. A tap takes a card to its own
 * screen, and a drag moves it in the pile. The + beside the line to ask on adds one, and the code button shows one
 * to a person. The Family card is not here: the accounts are what a parent holds for a child.
 */
export default function Wallet() {
  const { scenario, order, children } = useWallet();
  const pile = useMemo(() => pileOf(order, children), [order, children]);
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  const short = useShort();
  const playing = usePlaying(pile.length);
  const away = useSharedValue(0);
  // From the top of the first card down to the line to ask on.
  const room = frame.height - Math.max(insets.top, 10) - 78 - SEAT(short) - tabRoom(insets.bottom) - 58;
  const last = pile[pile.length - 1];
  const front = last === undefined ? null : accountOf(last) === null ? (last as CardId) : 'account';
  const step = pileStep(pile.length, room, front ? geometry(front, frame.width - 40, standing(front, short)).height : 0);
  if (!playing) return null;
  return (
    <Screen
      title="Wallet"
      mark={verificationStart(scenario) ? sampleMark : undefined}
      tabs="Wallet"
      away={away}
      right={(
        <Tap accessibilityRole="button" accessibilityLabel="Show an ID" onPress={() => router.push('/show')} hitSlop={8} scale={0.9}>
          <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="qr" size={22} color={look().control} />
          </Glass>
        </Tap>
      )}
      stack={pile.length ? <PeekStack key={playing} ids={pile} step={step} away={away} /> : undefined}
      dock={<AskDock chips={false} trailing={<FloatButton label="Add a credential or relationship" onPress={() => router.push('/add')} />} />}>
      {pile.length ? null : (
        <Sheet mt={14}>
          <Row first minHeight={66} left={<IconTile name="id" />} title="No cards yet" sub="Add an ID, a pass or a family card with the +." />
        </Sheet>
      )}
    </Screen>
  );
}
