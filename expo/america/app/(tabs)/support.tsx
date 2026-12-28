import { router } from 'expo-router';

import { Mark } from '../../../src/components/marks';
import { Prove } from '../../../src/components/prove';
import { Screen } from '../../../src/components/screen';
import { chevron, Heading, IconTile, Row, Sheet } from '../../../src/components/ui';
import { SOURCES } from '../../../src/sealing';
import { useFeature, useReview, useWallet } from '../../../src/store';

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
      <Heading>Your benefits</Heading>
      <Sheet>
        <Row first minHeight={68} left={<Mark name="dws" />} title={open ? 'Utah Medicaid review' : 'Utah Medicaid'} sub={sub} right={chevron} onPress={() => router.push(open ? '/renewal' : '/medicaid')} />
      </Sheet>
    </>
  );
}

/** The Benefits tab. Its route is not /benefits, because that is the finder it opens. */
export default function Support() {
  const { order, sealedFacts, returnFiled } = useWallet();
  const sealed = Object.values(sealedFacts);
  const proofs = useFeature('yourProofs');
  const refund = order.includes('refund');
  return (
    <Screen title="Benefits" tabs>
      <Sheet mt={12}>
        <Row first minHeight={68} left={<IconTile name="heart" />} title="Find benefits" sub="By what happened in your life, across agencies." right={chevron} onPress={() => router.push('/benefits')} />
        {proofs ? <Row minHeight={68} left={<IconTile name="qr" />} title="Your proofs" sub="Income and benefits, ready as one code." right={chevron} onPress={() => router.push('/proofs')} /> : null}
        <Row minHeight={68} left={<IconTile name="doc" />} title="Proof of income" sub="For a fee waiver, without pay stubs." right={chevron} onPress={() => router.push(order.includes('income') ? '/income' : '/income-request')} />
      </Sheet>
      <Review />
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
      <Prove />
    </Screen>
  );
}
