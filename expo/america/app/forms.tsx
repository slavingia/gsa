import { router } from 'expo-router';

import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Row, Sheet, Status } from '../../src/components/ui';
import { formsFor } from '../../src/forms/forms';
import { openRequest } from '../../src/records/directory';
import { useAsks, useDelegates, useFeature, useRecordRequests, useWallet } from '../../src/store';
import { available } from '../../src/verifier/channel';

/** What agencies are waiting for: requests to answer and forms to send. */
export default function Forms() {
  const { files, sent } = useWallet();
  const asking = useFeature('verifySomeone') && available;
  const inPerson = useFeature('verifierAgent');
  const asks = useAsks();
  const requests = useRecordRequests().map((plan) => ({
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
  const forms = formsFor(files);
  const acting = useDelegates().length;
  return (
    <Screen title="Forms" nav="back">
      {forms.length ? (
        <>
          <Heading mt={8}>Filled in for you</Heading>
          <Sheet>
            {forms.map((form, i) => (
              <Row key={form.id} first={i === 0} minHeight={68} left={<Mark name={form.from} />} title={form.name} sub={sent[form.id] ? `${form.number} · sent today` : form.about}
                right={sent[form.id] ? <Status>Sent</Status> : chevron} onPress={() => router.push({ pathname: '/form', params: { id: form.id } })} />
            ))}
          </Sheet>
        </>
      ) : null}
      <Heading>{inbox.length ? `Requests · ${inbox.length}` : 'Requests'}</Heading>
      <Sheet>
        {inbox.length === 0 ? <Row first minHeight={68} left={<IconTile name="check" />} title="No open requests" sub="Agencies and apps that ask will appear here." /> : null}
        {inbox.map((a, i) => (
          <Row key={a.id} first={i === 0} minHeight={68} left={<IconTile name={a.icon} />} title={a.title} sub={a.sub} right={chevron} onPress={a.open} />
        ))}
      </Sheet>
      <Heading>Other people</Heading>
      <Sheet>
        {asking ? <Row first minHeight={68} left={<IconTile name="verify" />} title="Verify someone" sub="Ask up to four yes-or-no questions." right={chevron} onPress={() => router.push('/verify-someone')} /> : null}
        {inPerson ? <Row first={!asking} minHeight={68} left={<IconTile name="building" />} title="Verify someone in person" sub="For Sample Agency, with their passport." right={chevron} onPress={() => router.push('/in-person-agent')} /> : null}
        <Row first={!asking && !inPerson} minHeight={68} left={<IconTile name="person" />} title="Let someone act for you" sub={acting ? `${acting} acting for you.` : 'A spouse, a child or a caregiver.'} right={chevron} onPress={() => router.push('/delegates')} />
      </Sheet>
    </Screen>
  );
}
