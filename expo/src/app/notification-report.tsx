import { Redirect, useLocalSearchParams } from 'expo-router';

import { Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet } from '../components/ui';
import { report, saveAlerts } from '../notify/device';
import { agency } from '../notify/directory';
import { useNotices } from '../notify/inbox';
import type { Reason } from '../notify/model';
import { closeFlow } from '../navigation';
import { alertsNow, reportNotice, setAlerts, useWallet } from '../store';

const REASONS: { id: Reason; title: string; sub: string }[] = [
  { id: 'not_expected', title: 'I have nothing open with them', sub: 'I don’t know why they would write to me' },
  { id: 'asks_for_secrets', title: 'It asks for something it shouldn’t', sub: 'A password, a code, a payment or a card number' },
  { id: 'not_useful', title: 'It isn’t useful', sub: 'Real, but not worth a notification' },
];

/** Tell Login.gov a notice was not expected. The agency sees a count for the template, never who reported. */
export default function NotificationReport() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const notice = useNotices().find((n) => n.id === id);
  const { alerts } = useWallet();
  if (!notice) return <Redirect href="/notifications" />;
  const name = agency(notice.agency)?.name ?? 'Login.gov';
  const allowed = alerts.agencies[notice.agency] !== false;
  const send = (reason: Reason) => {
    reportNotice(notice.id, reason);
    report(notice.id, reason);
  };
  if (!notice.reported) {
    return (
      <Screen title="What was wrong?" nav="close" lead="This goes to Login.gov, not to the sender." scrollLabel="Reasons">
        <Heading>{`About this notice from ${name}`}</Heading>
        <Sheet>
          {REASONS.map((r, i) => (
            <Row key={r.id} first={i === 0} minHeight={62} title={r.title} sub={r.sub} right={chevron} onPress={() => send(r.id)} />
          ))}
        </Sheet>
        <Note>No agency will ask for your password or a sign-in code in a notification.</Note>
      </Screen>
    );
  }
  return (
    <Screen title="Reported" nav="close" lead="You can change this in notification settings." scrollLabel="Report" actions={<Button primary label="Done" onPress={() => closeFlow('/notifications')} />}>
      <Sheet mt={10}>
        <Row first minHeight={66} left={<IconTile name="check" />} title="Login.gov will look into it" sub={`${name} sees how many people reported this kind of notice, not who did.`} />
      </Sheet>
      {notice.agency === 'login' ? null : (
        <Sheet mt={10}>
          <Row
            first
            minHeight={62}
            title={`Notifications from ${name}`}
            sub={allowed ? 'On' : `Off. ${name} will reach you another way.`}
            right={
              <Toggle
                label={`Notifications from ${name}`}
                value={allowed}
                onChange={(on) => {
                  setAlerts((a) => ({ ...a, agencies: { ...a.agencies, [notice.agency]: on } }));
                  saveAlerts(alertsNow());
                }}
              />
            }
          />
        </Sheet>
      )}
    </Screen>
  );
}
