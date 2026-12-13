import { useEffect } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Intro, Note, Sheet } from '../components/ui';
import { feel } from '../feel';
import { closeFlow } from '../navigation';
import { advanceDelivery, useWallet } from '../store';
import { Facts } from './document';
import { type Files } from './files';
import { names, origin, type Delivery } from './routes';

function answers({ plan, facts, updates }: Delivery, files: Files, home: string): Source[] {
  const { from, to, refusal, correction } = plan;
  const source = origin(from, files, home)!;
  const count = facts.length === 1 ? '1 field' : `${facts.length} fields`;
  return [
    { title: source.agency, sub: source.title, result: 'Confirmed', icon: from === 'verified' ? 'person' : 'building' },
    { title: 'Your wallet', icon: 'wallet', sub: refusal ? 'Check the type of proof first' : `You approved ${count}`, result: refusal ? 'Checked' : 'Sent' },
    ...to.map((id): Source => ({
      title: files[id]!.agency, sub: refusal ? 'Needs a different document' : correction ? 'Birth date review' : count,
      result: refusal ? 'Refused' : correction ? 'In review' : 'Received', tone: refusal ? 'plain' : 'good',
    })),
    ...updates.map(({ to }): Source => ({
      title: files[to]!.agency, sub: 'Automatic update from your wallet', result: 'Received',
    })),
  ];
}

function Send({ delivery }: { delivery: Delivery }) {
  const count = delivery.plan.to.length + delivery.updates.length + 2;
  const step = useAnswers(count, {
    onLast() {
      advanceDelivery(delivery, count);
      if (delivery.plan.refusal) feel('nope', 'warning');
      else feel('success', 'success');
    },
  });
  useEffect(() => {
    advanceDelivery(delivery, step);
  }, [delivery, step]);
  return null;
}

export function RecordTransfer() {
  const { sending } = useWallet();
  return sending ? <Send key={sending.delivery.id} delivery={sending.delivery} /> : null;
}

export function DeliveryProgress({ delivery }: { delivery: Delivery }) {
  const { sending, files, address } = useWallet();
  const { plan, facts, ongoing } = delivery;
  const { to, refusal, correction } = plan;
  const pending = sending?.delivery === delivery;
  const sources = answers(delivery, files, address.current);
  const title = pending ? 'Your approval' : refusal ? 'Not accepted' : correction ? 'Request received' : 'Record sent';
  const recipient = names(to, files);
  const intro = pending ? 'Your wallet delivers only the fields you approved.'
    : delivery.updates.length ? 'USPS confirmed your order. Your wallet sent the updates you approved.'
    : refusal ? 'No address was sent.' : correction ? 'The DMV will review the date. Your driving record hasn’t changed.'
      : `${recipient === 'IRS' || recipient === 'DMV' ? 'The ' : ''}${recipient} received the fields you chose.`;
  const lead = pending ? 'You can leave and check Activity.' : refusal ? 'No access granted.' : 'Your receipt is in Activity.';
  return (
    <Screen title={title} nav="close" lead={lead}
      actions={<Button primary label={pending ? 'Waiting for answers' : 'Done'} busy={pending} onPress={closeFlow} sound="back" />}>
      <Intro>{intro}</Intro>
      <View style={{ marginTop: 14 }}>
        <Answers sources={sources} step={pending ? sending.step : sources.length} />
      </View>
      {refusal ? (pending ? null : <Note>{refusal}</Note>) : (
        <View>
          <Heading>{delivery.updates.length ? 'Address you sent' : ongoing ? 'Ongoing' : 'One time'}</Heading>
          <Sheet><Facts fields={Object.fromEntries(facts)} /></Sheet>
          {ongoing ? <Note>End updates in Activity. Past copies stay with the recipient.</Note> : null}
        </View>
      )}
    </Screen>
  );
}
