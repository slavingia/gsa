import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AskDock } from '../../../src/components/ask-dock';
import { Glass } from '../../../src/components/glass';
import { Messages } from '../../../src/components/messages';
import { Tap } from '../../../src/components/motion';
import { Screen } from '../../../src/components/screen';
import { Icon, IconTile, Row, Sheet, Status, Txt } from '../../../src/components/ui';
import { look } from '../../../src/look';
import { connect, useLink } from '../../../src/notify/device';
import { useMessages } from '../../../src/notify/inbox';
import { useWallet } from '../../../src/store';
import { C, type } from '../../../src/theme';

/** One inbox for every agency. A row shows who sent it and the line that was safe to show on a lock screen. */
export default function Inbox() {
  const { personaId } = useWallet();
  const link = useLink();
  const messages = useMessages();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Screen
      title="Inbox"
      tabs="Inbox"
      scrollLabel="Inbox"
      right={(
        <Tap accessibilityRole="button" accessibilityLabel="Notification settings" onPress={() => router.push('/notification-settings')} hitSlop={8} scale={0.9}>
          <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bell" size={22} color={look().control} />
          </Glass>
        </Tap>
      )}
      dock={<AskDock />}>
      {link.status === 'down' ? (
        <Sheet mt={4}>
          <Row first minHeight={62} left={<IconTile name="info" />} title="The notification service isn’t answering" sub="Nothing new can arrive until it does." right={<Status color={C.blue}>Try again</Status>} onPress={() => connect(personaId)} />
        </Sheet>
      ) : null}
      {messages.length === 0 ? (
        <Sheet mt={4}>
          <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing yet. When an agency you use has news for you, it shows up here.</Txt>
        </Sheet>
      ) : null}
      {messages.length ? <View style={{ marginTop: 4 }}><Messages items={messages} now={now} /></View> : null}
    </Screen>
  );
}
