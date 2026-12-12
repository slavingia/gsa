import { router } from 'expo-router';

import { Screen } from '../../components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet, type IconName } from '../../components/ui';
import type { CardId } from '../../data';
import { useAsks, useWallet } from '../../store';

/** Something each card can prove face to face, in the order the rows are listed. */
const PROVE: { card: CardId; icon: IconName; title: string; sub: string; href: string }[] = [
  { card: 'license', icon: 'id', title: 'Prove your age', sub: 'Over 21, without your birth date.', href: '/license' },
  { card: 'passport', icon: 'doc', title: 'Prove you are a citizen', sub: 'Without your passport number.', href: '/passport' },
  { card: 'veteran', icon: 'qr', title: 'Prove you served', sub: 'Veteran status, yes or no.', href: '/veteran' },
  { card: 'employee', icon: 'building', title: 'Show your federal ID', sub: 'Prove you work for an agency.', href: '/employee' },
  { card: 'cac', icon: 'id', title: 'Show your CAC', sub: 'At a checkpoint, or anywhere else.', href: '/cac' },
  { card: 'parks', icon: 'doc', title: 'Show your parks pass', sub: 'At a park gate.', href: '/parks' },
  { card: 'itin', icon: 'calc', title: 'Prove your taxpayer ID', sub: 'Valid or not, without the number.', href: '/taxid' },
];

export default function Share() {
  const { order, verified } = useWallet();
  const asks = useAsks();
  const prove = PROVE.filter((p) => order.includes(p.card));
  return (
    <Screen title="Share" tabs>
      <Intro>Answer a request, prove something in person, or let someone act for you.</Intro>
      <Heading>Requests</Heading>
      <Sheet>
        {asks.length === 0 ? <Row first minHeight={68} left={<IconTile name="check" />} title="No open requests" sub="Agencies and apps that ask will appear here." /> : null}
        {asks.map((a, i) => (
          <Row key={a.id} first={i === 0} minHeight={68} left={<IconTile name={a.icon} />} title={a.title} sub={a.sub} right={chevron} onPress={() => router.push(a.href)} />
        ))}
      </Sheet>
      {verified ? <Rest prove={prove} /> : <Note>Once you are verified, you can prove things in person and let someone act for you.</Note>}
    </Screen>
  );
}

function Rest({ prove }: { prove: typeof PROVE }) {
  return (
    <>
      {prove.length ? <Heading>Face to face</Heading> : null}
      <Sheet>
        {prove.map((p, i) => (
          <Row key={p.card} first={i === 0} minHeight={68} left={<IconTile name={p.icon} />} title={p.title} sub={p.sub} right={chevron} onPress={() => router.push(p.href as never)} />
        ))}
      </Sheet>
      <Heading>Other people</Heading>
      <Sheet>
        <Row first minHeight={68} left={<IconTile name="person" />} title="Let someone act for you" sub="A spouse, a child or a caregiver." right={chevron} onPress={() => router.push('/delegates')} />
      </Sheet>
      <Heading>Other wallets</Heading>
      <Sheet>
        <Row first minHeight={68} left={<IconTile name="wallet" />} title="Your phone’s wallet" sub="Apple, Google or Samsung Wallet." right={chevron} onPress={() => router.push('/phone-wallet')} />
      </Sheet>
    </>
  );
}
