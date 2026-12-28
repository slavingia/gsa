import { router, type Href } from 'expo-router';

import { Mark } from '../../../src/components/marks';
import { Prove } from '../../../src/components/prove';
import { Screen } from '../../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet } from '../../../src/components/ui';
import { useAsks, useWallet } from '../../../src/store';

/** Login face to face: the IDs it holds, shown to a person instead of a website. */
export default function Show() {
  const { order } = useWallet();
  const asks = useAsks();
  return (
    <Screen title="Show" tabs>
      <Intro>Prove one thing about yourself without handing over your ID.</Intro>
      {asks.length ? (
        <>
          <Heading>{`Requests · ${asks.length}`}</Heading>
          <Sheet>
            {asks.map((ask, i) => (
              <Row key={ask.id} first={i === 0} minHeight={68} left={<IconTile name={ask.icon} />} title={ask.title} sub={ask.sub} right={chevron} onPress={() => router.push(`/${ask.id}` as Href)} />
            ))}
          </Sheet>
        </>
      ) : null}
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
