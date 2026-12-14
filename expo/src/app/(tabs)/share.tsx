import { router } from 'expo-router';

import { Screen } from '../../components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, type IconName } from '../../components/ui';
import { CARDS, type Copyable } from '../../data';
import { openRequest } from '../../records/directory';
import { useAsks, useRecordRequests, useWallet } from '../../store';

/** Something each card can prove face to face, in the order the rows are listed. */
const PROVE: { card: Exclude<Copyable, 'person'>; icon: IconName; title: string; sub: string }[] = [
  { card: 'license', icon: 'id', title: 'Prove your age', sub: 'Over 21, without your birth date.' },
  { card: 'passport', icon: 'doc', title: 'Prove you are a citizen', sub: 'Without your passport number.' },
  { card: 'veteran', icon: 'qr', title: 'Prove you served', sub: 'Veteran status, yes or no.' },
  { card: 'employee', icon: 'building', title: 'Show your federal ID', sub: 'Prove you work for an agency.' },
  { card: 'cac', icon: 'id', title: 'Show your CAC', sub: 'At a checkpoint, or anywhere else.' },
  { card: 'parks', icon: 'doc', title: 'Show your parks pass', sub: 'At a park gate.' },
];

export default function Share() {
  const { order, files } = useWallet();
  const asks = useAsks();
  const records = useRecordRequests();
  const requests = records.map((plan) => ({
    id: plan.id,
    icon: plan.blocked ? 'lock' as const : 'building' as const,
    title: files[plan.to]!.agency,
    sub: plan.summary + (plan.blocked ? ' · Blocked' : ''),
    open: () => openRequest(plan.id),
  }));
  const inbox = [
    ...requests.slice(0, 2),
    ...asks.map((ask) => ({ ...ask, open: () => router.push(`/${ask.id}`) })),
    ...requests.slice(2),
  ];
  const prove = PROVE.filter((p) => order.includes(p.card));
  return (
    <Screen title="Share" tabs>
      <Intro>See who’s asking and why. Approve only what you want to share, or decline.</Intro>
      <Heading>{inbox.length ? `Requests · ${inbox.length}` : 'Requests'}</Heading>
      <Sheet>
        {inbox.length === 0 ? <Row first minHeight={68} left={<IconTile name="check" />} title="No open requests" sub="Agencies and apps that ask will appear here." /> : null}
        {inbox.map((a, i) => (
          <Row key={a.id} first={i === 0} minHeight={68} left={<IconTile name={a.icon} />} title={a.title} sub={a.sub} right={chevron} onPress={a.open} />
        ))}
      </Sheet>
      <Heading>Face to face</Heading>
      <Sheet>
        {prove.map((p, i) => (
          <Row key={p.card} first={i === 0} minHeight={68} left={<IconTile name={p.icon} />} title={p.title} sub={p.sub} right={chevron} onPress={() => router.push(CARDS[p.card].href)} />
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
    </Screen>
  );
}
