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
import { origin, type Delivery } from './routes';

function answers({ plan, facts, updates, ongoing }: Delivery, files: Files, home: string): Source[] {
  const { from, to, refusal, correction } = plan;
  const source = origin(from, files, home)!;
  const count = facts.length === 1 ? '1 field' : `${facts.length} fields`;
  return [
    { title: source.agency, sub: source.title, result: 'Confirmed', icon: from === 'verified' ? 'person' : 'building' },
    { title: 'Your wallet', icon: 'wallet', sub: refusal ? 'Check the type of proof first' : `${count} approved`, result: refusal ? 'Checked' : ongoing ? 'Ongoing' : 'Once' },
    { title: files[to]!.agency, sub: refusal ? 'Needs a different document' : correction ? 'Birth date review' : count,
      result: refusal ? 'Refused' : correction ? 'In review' : 'Received', tone: refusal ? 'plain' : 'good' },
    ...updates.map(({ to }): Source => ({
      title: files[to]!.agency, sub: 'Approved address update', result: 'Received',
    })),
  ];
}

function Approval({ delivery }: { delivery: Delivery }) {
  const count = 3 + delivery.updates.length;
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
  return sending ? <Approval key={sending.delivery.id} delivery={sending.delivery} /> : null;
}

export function DeliveryProgress({ delivery }: { delivery: Delivery }) {
  const { sending, files, address } = useWallet();
  const { plan, facts, ongoing } = delivery;
  const { to, refusal, correction } = plan;
  const pending = sending?.delivery === delivery;
  const sources = answers(delivery, files, address.current);
  const title = pending ? 'Your approval' : refusal ? 'Not accepted' : correction ? 'In review' : 'Request approved';
  const recipient = files[to]!.short;
  const intro = pending ? (refusal ? 'Checking the document type before sharing an address.' : 'Checking your approval with the source and the requesting office.')
    : delivery.updates.length ? 'USPS confirmed the order. Only offices with your approval got an update.'
    : refusal ? 'The DMV refused the forwarding order. No address was shared.'
      : correction ? 'The DMV will review the date. Your driving record hasn’t changed.'
        : `${recipient === 'IRS' || recipient === 'DMV' ? 'The ' : ''}${recipient} received only the details below.`;
  const lead = pending ? 'You can leave and check Activity.' : refusal ? 'No access granted.' : 'Your receipt is in Activity.';
  return (
    <Screen title={title} nav="close" lead={lead}
      actions={<Button primary label={pending ? 'Waiting for answers' : 'Done'} busy={pending} onPress={() => closeFlow('/share')} sound="back" />}>
      <Intro>{intro}</Intro>
      <View style={{ marginTop: 14 }}>
        <Answers sources={sources} step={pending ? sending.step : sources.length} />
      </View>
      {refusal ? (pending ? null : <Note>{refusal}</Note>) : (
        <View>
          <Heading>{delivery.updates.length ? 'Mail forwarding' : ongoing ? 'Ongoing' : 'One time'}</Heading>
          <Sheet><Facts fields={Object.fromEntries(facts)} /></Sheet>
          {ongoing ? <Note>End updates in Activity. The agency keeps any details it already received.</Note> : null}
        </View>
      )}
    </Screen>
  );
}
