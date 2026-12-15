import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Row, Sheet, Status, Txt } from '../components/ui';
import { connect, useLink } from '../notify/device';
import { agency, kind, MARKS } from '../notify/directory';
import { openNotice, useNotices, type Listed } from '../notify/inbox';
import { when } from '../notify/model';
import { useWallet } from '../store';
import { C, type } from '../theme';

function Rows({ items, now }: { items: Listed[]; now: number }) {
  return (
    <Sheet>
      {items.map((n, i) => {
        const from = agency(n.agency)?.name ?? 'Login.gov';
        const time = when(n.at, now);
        return (
          <Row
            key={n.id}
            first={i === 0}
            minHeight={66}
            label={`${from}. ${n.title}. ${kind(n.category).title}. ${time}.${n.read ? '' : ' New.'}`}
            left={<Mark name={MARKS[n.agency]} size={40} />}
            title={from}
            sub={n.title}
            right={
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Txt style={type(12.5, 16, n.read ? 400 : 600, n.read ? C.ink2 : C.blue)}>{time}</Txt>
                {chevron}
              </View>
            }
            onPress={() => openNotice(n)}
          />
        );
      })}
    </Sheet>
  );
}

/** One inbox for every agency. A row shows who sent it and the line that was safe to show on a lock screen. */
export default function Notifications() {
  const { personaId } = useWallet();
  const link = useLink();
  const notices = useNotices();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const fresh = notices.filter((n) => !n.read);
  const earlier = notices.filter((n) => n.read);
  return (
    <Screen
      title="Notifications"
      nav="back"
      lead="Agencies reach you here through Login.gov."
      scrollLabel="Notifications"
      actions={<Button label="Notification settings" onPress={() => router.push('/notification-settings')} />}>
      {link.status === 'down' ? (
        <Sheet mt={8}>
          <Row first minHeight={62} left={<IconTile name="info" />} title="The notification service isn’t answering" sub="Nothing new can arrive until it does." right={<Status color={C.blue}>Try again</Status>} onPress={() => connect(personaId)} />
        </Sheet>
      ) : null}
      {notices.length === 0 ? (
        <Sheet mt={12}>
          <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing yet. When an agency you use has news for you, it shows up here.</Txt>
        </Sheet>
      ) : null}
      {fresh.length ? <Heading>New</Heading> : null}
      {fresh.length ? <Rows items={fresh} now={now} /> : null}
      {earlier.length ? <Heading>Earlier</Heading> : null}
      {earlier.length ? <Rows items={earlier} now={now} /> : null}
    </Screen>
  );
}
