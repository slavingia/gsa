import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '../../src/components/glass';
import { Messages } from '../../src/components/messages';
import { Screen } from '../../src/components/screen';
import { Heading, IconTile, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { connect, useLink } from '../../src/notify/device';
import { useMessages } from '../../src/notify/inbox';
import { useWallet } from '../../src/store';
import { C, type } from '../../src/theme';

/** One inbox for every agency. A row shows who sent it and the line that was safe to show on a lock screen. */
export default function Notifications() {
  const { personaId } = useWallet();
  const link = useLink();
  const messages = useMessages();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const fresh = messages.filter((n) => !n.read);
  const earlier = messages.filter((n) => n.read);
  return (
    <Screen
      title="Messages"
      nav="back"
      lead="Every agency reaches you here."
      scrollLabel="Messages"
      actions={<Button label="Notification settings" onPress={() => router.push('/notification-settings')} />}>
      {link.status === 'down' ? (
        <Sheet mt={8}>
          <Row first minHeight={62} left={<IconTile name="info" />} title="The notification service isn’t answering" sub="Nothing new can arrive until it does." right={<Status color={C.blue}>Try again</Status>} onPress={() => connect(personaId)} />
        </Sheet>
      ) : null}
      {messages.length === 0 ? (
        <Sheet mt={12}>
          <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing yet. When an agency you use has news for you, it shows up here.</Txt>
        </Sheet>
      ) : null}
      {fresh.length ? <Heading>New</Heading> : null}
      {fresh.length ? <Messages items={fresh} now={now} /> : null}
      {earlier.length ? <Heading>Earlier</Heading> : null}
      {earlier.length ? <Messages items={earlier} now={now} /> : null}
    </Screen>
  );
}
