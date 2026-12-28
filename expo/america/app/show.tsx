import { router } from 'expo-router';

import { Mark } from '../../src/components/marks';
import { Prove } from '../../src/components/prove';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet } from '../../src/components/ui';
import { useWallet } from '../../src/store';

/** Face to face: the IDs in the wallet, shown to a person instead of a website. */
export default function Show() {
  const { order } = useWallet();
  return (
    <Screen title="Show an ID" nav="back">
      <Intro>Prove one thing about yourself without handing over your ID.</Intro>
      <Heading>Travel</Heading>
      <Sheet>
        <Row first minHeight={68} left={<Mark name="tsa" />} title="TSA checkpoint" sub="Show your verified identity by QR or tap." right={chevron} onPress={() => router.push('/checkpoint')} />
        {order.includes('passport') ? <Row minHeight={68} left={<IconTile name="plane" />} title="Coming home" sub="Travel with your physical passport." right={chevron} onPress={() => router.push('/arrival')} /> : null}
      </Sheet>
      <Prove />
      <Heading>Other wallets</Heading>
      <Sheet>
        <Row first minHeight={68} left={<IconTile name="wallet" />} title="Your phone’s wallet" sub="Apple, Google or Samsung Wallet." right={chevron} onPress={() => router.push('/phone-wallet')} />
      </Sheet>
    </Screen>
  );
}
