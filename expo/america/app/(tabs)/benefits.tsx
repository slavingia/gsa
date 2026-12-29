import { router } from 'expo-router';

import { useAnswers } from '../../../src/benefits/answers';
import { benefitsFor, EVENT_IDS, EVENTS } from '../../../src/benefits/finder';
import { AskDock } from '../../../src/components/ask-dock';
import { Mark } from '../../../src/components/marks';
import { Screen } from '../../../src/components/screen';
import { chevron, Heading, Icon, IconTile, Note, Row, Sheet, type IconName } from '../../../src/components/ui';
import { SOURCES } from '../../../src/sealing';
import { useFeature, useReview, useWallet } from '../../../src/store';
import { C } from '../../../src/theme';

const ICONS: Record<string, IconName> = { 'death-of-a-loved-one': 'heart', disability: 'health', retirement: 'clock' };

/** A benefit the person already has, and what it needs from them. */
function Review() {
  const found = useReview();
  if (!found) return null;
  const { renewal: { status }, review } = found;
  const open = status === 'due' || status === 'declined';
  const sub = status === 'due' ? `Due ${review.due}. Review and approve.`
    : status === 'declined' ? `Declined. Due ${review.due}.`
    : status === 'follow' ? `DWS needs one thing by ${review.followUp.due}.`
    : `Renewed through ${review.through}.`;
  return (
    <>
      <Heading mt={6}>Your benefits</Heading>
      <Sheet>
        <Row first minHeight={68} left={<Mark name="dws" />} title={open ? 'Utah Medicaid review' : 'Utah Medicaid'} sub={sub} right={chevron} onPress={() => router.push(open ? '/renewal' : '/medicaid')} />
      </Sheet>
    </>
  );
}

/**
 * The Benefits tab: the ones a person has, the finder, and the proofs an office asks for. The finder starts where
 * USA.gov's does, with what happened and not with an agency.
 */
export default function Benefits() {
  const { facts } = useAnswers();
  const { order, sealedFacts, returnFiled } = useWallet();
  const sealed = Object.values(sealedFacts);
  const proofs = useFeature('yourProofs');
  const refund = order.includes('refund');
  const review = !!useReview();
  return (
    <Screen title="Benefits" tabs="Benefits" scrollLabel="Benefits" dock={<AskDock />}>
      <Review />
      <Heading mt={review ? 18 : 6}>Find benefits by life event</Heading>
      <Sheet>
        {EVENT_IDS.map((id, i) => (
          <Row key={id} first={i === 0} minHeight={68} left={<IconTile name={ICONS[id]} />} title={EVENTS[id].title} sub={`${benefitsFor(id).length} benefits`} right={chevron} onPress={() => router.push(`/benefit-questions?event=${id}`)} />
        ))}
      </Sheet>
      <Note>Answer once and see the federal benefits you may be eligible for, across agencies. Your answers stay on this phone.</Note>
      <Heading>Proof for an office</Heading>
      <Sheet>
        {proofs ? <Row first minHeight={68} left={<IconTile name="qr" />} title="Your proofs" sub="Income and benefits, ready as one code." right={chevron} onPress={() => router.push('/proofs')} /> : null}
        <Row first={!proofs} minHeight={68} left={<IconTile name="doc" />} title="Proof of income" sub="For a scholarship, without pay stubs." right={chevron} onPress={() => router.push(order.includes('income') ? '/income' : '/income-request')} />
        {sealed.map((held) => {
          const source = SOURCES[held.fact];
          return (
            <Row key={held.fact} minHeight={68} left={source.mark ? <Mark name={source.mark} /> : <IconTile name="health" />} title={source.title}
              sub={held.seals.length ? 'Sealed. Answer one question, yes or no.' : 'Sealed and used up. Seal it again.'} right={chevron} onPress={() => router.push({ pathname: '/sealed-fact', params: { fact: held.fact } })} />
          );
        })}
      </Sheet>
      {returnFiled || refund ? (
        <>
          <Heading>Taxes</Heading>
          <Sheet>
            {returnFiled ? (
              <Row first minHeight={68} left={<Mark name="irs" />} title={returnFiled.answer ? '2026 federal tax return' : 'A tax return in your name'} right={chevron} onPress={() => router.push('/return-filed')}
                sub={returnFiled.answer === 'yes' ? 'You said you filed it. The IRS is processing it.' : returnFiled.answer === 'no' ? 'You said it wasn’t you. Stopped.' : 'Filed today. The IRS is waiting for your answer.'} />
            ) : null}
            {refund ? <Row first={!returnFiled} minHeight={68} left={<Mark name="irs" />} title="Tax refund" sub="Choose where the IRS sends it." right={chevron} onPress={() => router.push('/refund')} /> : null}
          </Sheet>
        </>
      ) : null}
      <Heading>Already answered by your wallet</Heading>
      <Sheet>
        {facts.map((f, i) => (
          <Row key={f.key} first={i === 0} minHeight={56} left={<Icon name="check" size={20} sw={2.4} color={C.green} />} title={f.says} sub={f.from} />
        ))}
      </Sheet>
      <Note>The life events, questions and rules are the ones USA.gov’s benefit finder published. Each agency decides who is eligible. Nothing here is an application.</Note>
    </Screen>
  );
}
