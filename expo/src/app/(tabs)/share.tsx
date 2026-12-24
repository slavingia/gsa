import { router } from 'expo-router';

import { Mark } from '../../components/marks';
import { Screen } from '../../components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, type IconName } from '../../components/ui';
import { CARDS, type Copyable } from '../../data';
import { openRequest } from '../../records/directory';
import { available } from '../../verifier/channel';
import { useAsks, usePersona, useRecordRequests, useFeature, useReview, useWallet } from '../../store';
import { SOURCES } from '../../sealing';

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

function Benefits() {
  const found = useReview();
  const lifeEvents = useFeature('lifeEvents');
  const finder = (first: boolean) => <Row first={first} minHeight={68} left={<IconTile name="heart" />} title="Find benefits" sub="By what happened in your life, across agencies." right={chevron} onPress={() => router.push('/benefits')} />;
  if (!found) {
    return (
      <Sheet>
        {lifeEvents ? finder(true) : <Row first minHeight={68} left={<IconTile name="health" />} title="No reviews due" sub="A state’s benefit review appears here." />}
      </Sheet>
    );
  }
  const { renewal: { status }, review } = found;
  const open = status === 'due' || status === 'declined';
  const sub = status === 'due' ? `Due ${review.due}. Review and approve.`
    : status === 'declined' ? `Declined. Due ${review.due}.`
    : status === 'follow' ? `DWS needs one thing by ${review.followUp.due}.`
    : `Renewed through ${review.through}.`;
  return (
    <Sheet>
      <Row first minHeight={68} left={<Mark name="dws" />} title={open ? 'Utah Medicaid review' : 'Utah Medicaid'} sub={sub} right={chevron} onPress={() => router.push(open ? '/renewal' : '/medicaid')} />
      {lifeEvents ? finder(false) : null}
    </Sheet>
  );
}

export default function Share() {
  const { order, files, sealedFacts, returnFiled } = useWallet();
  const sealed = Object.values(sealedFacts);
  const proofs = useFeature('yourProofs');
  const asking = useFeature('verifySomeone') && available;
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
  const { marriage } = usePersona();
  return (
    <Screen title="Share" tabs>
      <Intro>See who’s asking and why. Approve only what you want to share, or decline.</Intro>
      {sealed.length ? (
        <>
          <Heading>Sealed proofs</Heading>
          <Sheet>
            {sealed.map((held, i) => {
              const source = SOURCES[held.fact];
              return (
                <Row key={held.fact} first={i === 0} minHeight={68} left={source.mark ? <Mark name={source.mark} /> : <IconTile name="health" />} title={source.title}
                  sub={held.seals.length ? 'Answer one question, yes or no.' : 'Used up. Seal it again.'} right={chevron} onPress={() => router.push({ pathname: '/sealed-fact', params: { fact: held.fact } })} />
              );
            })}
          </Sheet>
        </>
      ) : null}
      {returnFiled ? (
        <>
          <Heading>Taxes</Heading>
          <Sheet>
            <Row first minHeight={68} left={<Mark name="irs" />} title={returnFiled.answer ? '2026 federal tax return' : 'A tax return in your name'} right={chevron} onPress={() => router.push('/return-filed')}
              sub={returnFiled.answer === 'yes' ? 'You said you filed it. The IRS is processing it.' : returnFiled.answer === 'no' ? 'You said it wasn’t you. Stopped.' : 'Filed today. The IRS is waiting for your answer.'} />
          </Sheet>
        </>
      ) : null}
      <Heading>Benefits</Heading>
      <Benefits />
      {proofs ? (
        <Sheet mt={10}>
          <Row first minHeight={68} left={<IconTile name="qr" />} title="Your proofs" sub="Income and benefits, ready as one code." right={chevron} onPress={() => router.push('/proofs')} />
        </Sheet>
      ) : null}
      <Heading>{inbox.length ? `Requests · ${inbox.length}` : 'Requests'}</Heading>
      <Sheet>
        {inbox.length === 0 ? <Row first minHeight={68} left={<IconTile name="check" />} title="No open requests" sub="Agencies and apps that ask will appear here." /> : null}
        {inbox.map((a, i) => (
          <Row key={a.id} first={i === 0} minHeight={68} left={<IconTile name={a.icon} />} title={a.title} sub={a.sub} right={chevron} onPress={a.open} />
        ))}
      </Sheet>
      <Heading>Travel</Heading>
      <Sheet>
        <Row first minHeight={68} left={<Mark name="tsa" />} title="TSA checkpoint" sub="Show your verified identity by QR or tap." right={chevron} onPress={() => router.push('/checkpoint')} />
        {order.includes('passport') ? <Row minHeight={68} left={<IconTile name="plane" />} title="Coming home" sub="Travel with your physical passport." right={chevron} onPress={() => router.push('/arrival')} /> : null}
      </Sheet>
      <Heading>Face to face</Heading>
      <Sheet>
        {prove.map((p, i) => (
          <Row first={i === 0} key={p.card} minHeight={68} left={<IconTile name={p.icon} />} title={p.title} sub={p.sub} right={chevron} onPress={() => router.push(CARDS[p.card].href)} />
        ))}
        {marriage ? <Row first={prove.length === 0} minHeight={68} left={<IconTile name="spouse" />} title="Prove you’re married" sub="At a tow yard, without the certificate." right={chevron} onPress={() => router.push('/marriage')} /> : null}
      </Sheet>
      <Heading>Other people</Heading>
      <Sheet>
        {asking ? <Row first minHeight={68} left={<IconTile name="verify" />} title="Verify someone" sub="Ask up to four yes-or-no questions." right={chevron} onPress={() => router.push('/verify-someone')} /> : null}
        <Row first={!asking} minHeight={68} left={<IconTile name="person" />} title="Let someone act for you" sub="A spouse, a child or a caregiver." right={chevron} onPress={() => router.push('/delegates')} />
      </Sheet>
      <Heading>Other wallets</Heading>
      <Sheet>
        <Row first minHeight={68} left={<IconTile name="wallet" />} title="Your phone’s wallet" sub="Apple, Google or Samsung Wallet." right={chevron} onPress={() => router.push('/phone-wallet')} />
      </Sheet>
    </Screen>
  );
}
