import { Segmented, Toggle } from '../components/controls';
import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { Heading, IconTile, Note, Row, Sheet, Status } from '../components/ui';
import { enablePush, saveAlerts, useLink } from '../notify/device';
import { AGENCIES, KINDS, MARKS, QUIET } from '../notify/directory';
import type { Alerts } from '../notify/model';
import { alertsNow, setAlerts, useWallet } from '../store';
import { C } from '../theme';

const PUSH = {
  on: ['Alerts reach this browser', 'Even when this page is closed'],
  off: ['Turn on alerts for this browser', 'Your browser will ask first'],
  blocked: ['Alerts are blocked in this browser', 'Allow notifications for this site to change that'],
  unavailable: ['This browser can’t take alerts', 'New notices still arrive while this is open'],
} as const;

/** What may interrupt, who may send, and when. The switches are kept by Login.gov; agencies are not told about them. */
export default function NotificationSettings() {
  const { alerts } = useWallet();
  const link = useLink();
  const change = (next: (a: Alerts) => Alerts) => {
    setAlerts(next);
    saveAlerts(alertsNow());
  };
  const window = Math.max(0, QUIET.findIndex((q) => q.start === alerts.quiet.start));
  return (
    <Screen title="Notification settings" nav="back" lead="Agencies are not told what you choose here." scrollLabel="Settings">
      {link.status === 'on' ? (
        <Sheet mt={8}>
          <Row first minHeight={60} left={<IconTile name="phone" />} title={PUSH[link.push][0]} sub={PUSH[link.push][1]} right={link.push === 'on' ? <Status>On</Status> : link.push === 'off' ? <Status color={C.blue}>Turn on</Status> : undefined} onPress={link.push === 'off' ? enablePush : undefined} />
        </Sheet>
      ) : null}
      <Heading>What can alert you</Heading>
      <Sheet>
        {KINDS.map((k, i) => (
          <Row
            key={k.id}
            first={i === 0}
            minHeight={60}
            title={k.title}
            sub={k.id === 'security' ? 'Always on, so a sign-in is never missed' : k.about}
            right={k.id === 'security' ? <Status color={C.ink2}>Always on</Status> : <Toggle label={k.title} value={alerts.categories[k.id]} onChange={(on) => change((a) => ({ ...a, categories: { ...a.categories, [k.id]: on } }))} />}
          />
        ))}
      </Sheet>
      <Note>A kind that is off still arrives here, without a sound or a banner.</Note>
      <Heading>Who can send</Heading>
      <Sheet>
        {AGENCIES.filter((a) => a.id !== 'login').map((a, i) => (
          <Row
            key={a.id}
            first={i === 0}
            minHeight={58}
            left={<Mark name={MARKS[a.id]} size={36} />}
            title={a.name}
            sub={alerts.agencies[a.id] === false ? 'Off. They’ll reach you another way.' : 'On'}
            right={<Toggle label={`Notifications from ${a.name}`} value={alerts.agencies[a.id] !== false} onChange={(on) => change((n) => ({ ...n, agencies: { ...n.agencies, [a.id]: on } }))} />}
          />
        ))}
      </Sheet>
      <Heading>Muted</Heading>
      <Sheet>
        {AGENCIES.filter((a) => a.id !== 'login').map((a, i) => (
          <Row
            key={a.id}
            first={i === 0}
            minHeight={54}
            title={a.name}
            sub={alerts.muted[a.id] ? 'Arrives without a sound or a banner' : 'Can alert you'}
            right={<Toggle label={`Mute ${a.name}`} value={alerts.muted[a.id] === true} onChange={(on) => change((n) => ({ ...n, muted: { ...n.muted, [a.id]: on } }))} />}
          />
        ))}
      </Sheet>
      <Heading>When you read a message</Heading>
      <Sheet>
        <Row first minHeight={60} title="Tell the agency I read it" sub={alerts.receipts ? 'In a conversation, the agency sees that you opened its message' : 'In a conversation, the agency is not told'} right={<Toggle label="Tell the agency I read it" value={alerts.receipts} onChange={(receipts) => change((a) => ({ ...a, receipts }))} />} />
      </Sheet>
      <Heading>Quiet hours</Heading>
      <Sheet>
        <Row first minHeight={60} title="Hold notices overnight" sub="They arrive when quiet hours end" right={<Toggle label="Quiet hours" value={alerts.quiet.on} onChange={(on) => change((a) => ({ ...a, quiet: { ...a.quiet, on } }))} />} />
      </Sheet>
      {alerts.quiet.on ? (
        <Sheet mt={8} style={{ padding: 4 }}>
          <Segmented inset label="Quiet hours" options={QUIET.map((q) => q.label)} index={window} onChange={(i) => change((a) => ({ ...a, quiet: { ...a.quiet, start: QUIET[i].start, end: QUIET[i].end } }))} />
        </Sheet>
      ) : null}
      <Heading>On the lock screen</Heading>
      <Sheet>
        <Row first minHeight={60} title="Show who it’s from" sub={alerts.names ? 'The agency and one general line' : 'Only “You have a new message”'} right={<Toggle label="Show who it’s from" value={alerts.names} onChange={(names) => change((a) => ({ ...a, names }))} />} />
      </Sheet>
      <Note>A deadline always comes by mail or in your agency account too. A notification is never the only notice.</Note>
    </Screen>
  );
}
