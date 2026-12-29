import { router } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';

import { useScan } from '../../components/scan';
import { AskDock } from '../../../src/components/ask-dock';
import { FloatButton, Glass } from '../../../src/components/glass';
import { Tap } from '../../../src/components/motion';
import { Screen } from '../../../src/components/screen';
import { PeekStack, usePile } from '../../../src/components/stack';
import { Icon, IconTile, Row, Sheet } from '../../../src/components/ui';
import { look } from '../../../src/look';
import { usePlaying } from '../../../src/screens/playing';
import { useWallet } from '../../../src/store';
import { sampleMark, verificationStart } from '../../../src/verifier/channel';

/**
 * The wallet: every ID and card the person holds, and a card for each child's Trump Account, tucked one behind
 * another with the one in front whole. The pile runs on under the glass at the bottom. A tap takes a card to its own
 * screen while the rest go down to wait at the foot of it, and a drag moves it in the pile. The + beside the line to
 * ask on adds one, and the code button shows one to a person. With an idea on that scans codes, the code button opens
 * the camera instead, and showing an ID is a button under it. The Family card is not here: the accounts are what a
 * parent holds for a child.
 */
export default function Wallet() {
  const { scenario } = useWallet();
  const { pile, step, top, waits } = usePile();
  const playing = usePlaying(pile.length);
  const away = useSharedValue(0);
  const scan = useScan();
  if (!playing) return null;
  return (
    <Screen
      title="Wallet"
      mark={verificationStart(scenario) ? sampleMark : undefined}
      tabs="Wallet"
      away={away}
      overlay={scan.overlay}
      right={(
        <Tap accessibilityRole="button" accessibilityLabel={scan.can ? scan.label : 'Show an ID'} onPress={scan.can ? scan.open : () => router.push('/show')} hitSlop={8} scale={0.9}>
          <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="qr" size={22} color={look().control} />
          </Glass>
        </Tap>
      )}
      stack={pile.length ? <PeekStack key={playing} ids={pile} step={step} foot={waits - top} away={away} /> : undefined}
      dock={<AskDock chips={false} trailing={<FloatButton label="Add a credential or relationship" onPress={() => router.push('/add')} />} />}>
      {pile.length ? null : (
        <Sheet mt={14}>
          <Row first minHeight={66} left={<IconTile name="id" />} title="No cards yet" sub="Add an ID, a pass or a family card with the +." />
        </Sheet>
      )}
    </Screen>
  );
}
