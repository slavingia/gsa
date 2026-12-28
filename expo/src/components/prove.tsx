import { router } from 'expo-router';

import { CARDS, type Copyable } from '../data';
import { thisApp } from '../apps/which';
import { usePersona, useWallet } from '../store';
import { chevron, Heading, IconTile, Row, Sheet, type IconName } from './ui';

/** Something each card can prove face to face, in the order the rows are listed. */
const PROVE: { card: Exclude<Copyable, 'person'>; icon: IconName; title: string; sub: string }[] = [
  { card: 'license', icon: 'id', title: 'Prove your age', sub: 'Over 21, without your birth date.' },
  { card: 'passport', icon: 'doc', title: 'Prove you are a citizen', sub: 'Without your passport number.' },
  { card: 'veteran', icon: 'qr', title: 'Prove you served', sub: 'Veteran status, yes or no.' },
  { card: 'employee', icon: 'building', title: 'Show your federal ID', sub: 'Prove you work for an agency.' },
  { card: 'cac', icon: 'id', title: 'Show your CAC', sub: 'At a checkpoint, or anywhere else.' },
  { card: 'parks', icon: 'doc', title: 'Show your parks pass', sub: 'At a park gate.' },
  { card: 'itin', icon: 'calc', title: 'Prove your taxpayer ID', sub: 'Valid or not, without the number.' },
];

/** What this app’s cards can prove to a person standing there. Nothing is drawn when they can’t prove anything. */
export function Prove() {
  const { order } = useWallet();
  const { marriage } = usePersona();
  const prove = PROVE.filter((p) => order.includes(p.card));
  const married = thisApp() === 'america' && marriage;
  if (!prove.length && !married) return null;
  return (
    <>
      <Heading>Face to face</Heading>
      <Sheet>
        {prove.map((p, i) => (
          <Row first={i === 0} key={p.card} minHeight={68} left={<IconTile name={p.icon} />} title={p.title} sub={p.sub} right={chevron} onPress={() => router.push(CARDS[p.card].href)} />
        ))}
        {married ? <Row first={prove.length === 0} minHeight={68} left={<IconTile name="spouse" />} title="Prove you’re married" sub="At a tow yard, without the certificate." right={chevron} onPress={() => router.push('/marriage')} /> : null}
      </Sheet>
    </>
  );
}
