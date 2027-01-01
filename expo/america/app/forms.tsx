import { router } from 'expo-router';

import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Row, Sheet, Status } from '../../src/components/ui';
import { on } from '../../src/flags';
import { formsFor } from '../../src/forms/forms';
import { useHosted } from '../../src/hosted/mine';
import { usePosted } from '../../src/hosted/posted';
import { openRequest } from '../../src/records/directory';
import { useAsks, useDelegates, useFeature, useRecordRequests, useWallet } from '../../src/store';
import { available } from '../../src/verifier/channel';

/** What agencies are waiting for: requests to answer and forms to send. */
export default function Forms() {
  const { files, sent } = useWallet();
  const asking = useFeature('verifySomeone') && available;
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
  const between = useFeature('betweenJobs') && on('hostedForms');
  const { sent: week, decision } = useHosted();
  const typed = usePosted();
  return (
    <Screen title="Forms" nav="back">
      {between ? (
        <>
          <Heading mt={8}>From your state</Heading>
          <Sheet>
            <Row first minHeight={68} left={<Mark name="dws" />} title="Weekly unemployment claim" sub={week ? `Utah Workforce Services · ${decision ? 'decided' : 'sent today'}` : 'Utah Workforce Services'} right={week ? <Status>{decision ? 'Decided' : 'Sent'}</Status> : chevron} onPress={() => router.push('/weekly')} />
          </Sheet>
        </>
      ) : null}
      {typed ? (
        <>
          <Heading mt={8}>Opened from an agency</Heading>
          <Sheet>
            <Row first minHeight={68} left={<Mark name={typed.agency === 'utah' ? 'dws' : typed.agency} />} title={typed.form.name} sub={`${typed.who.full}${typed.sent ? ' · sent today' : ''}`} right={typed.sent ? <Status>Sent</Status> : chevron} onPress={() => router.push('/typed')} />
          </Sheet>
        </>
      ) : null}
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
        <Row first={!asking} minHeight={68} left={<IconTile name="person" />} title="Let someone act for you" sub={acting ? `${acting} acting for you.` : 'A spouse, a child or a caregiver.'} right={chevron} onPress={() => router.push('/delegates')} />
      </Sheet>
    </Screen>
  );
}
