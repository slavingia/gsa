import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AskBox } from '../../components/chat';
import { Mark } from '../../components/marks';
import { Screen } from '../../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet, Status, Txt } from '../../components/ui';
import { useShort } from '../../frame';
import { EXAMPLES } from '../../notify/assistant';
import { connect, useLink } from '../../notify/device';
import { MARKS } from '../../notify/directory';
import { openNotice, useConversations } from '../../notify/inbox';
import { when } from '../../notify/model';
import { ask } from '../../notify/talk';
import { usePersona, useWallet } from '../../store';
import { C, onDenim, type } from '../../theme';

const openAsk = () => router.push({ pathname: '/conversation', params: { with: 'ask' } });

export default function Chat() {
  const person = usePersona();
  const { personaId, turns } = useWallet();
  const link = useLink();
  const short = useShort();
  const conversations = useConversations();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const start = (question: string) => {
    ask(question);
    openAsk();
  };
  const asked = turns.filter((t) => t.from === 'person');
  return (
    <Screen title={`Hello, ${person.first}`} tabs="Chat">
      <Txt style={[type(14.5, 20, 500, '#E4EBF8'), onDenim, { marginHorizontal: 22, marginTop: short ? 0 : 4 }]}>Whatever you need from government, start here.</Txt>
      <View style={{ marginHorizontal: 16, marginTop: short ? 8 : 14 }}>
        <AskBox label="Describe what you need" placeholder={`Try ‘${EXAMPLES[0]}’`} send="Ask" onSend={start} />
      </View>
      {link.status === 'down' ? (
        <Sheet mt={10}>
          <Row first minHeight={62} left={<IconTile name="info" />} title="Messages aren’t arriving" sub="The service that carries them isn’t answering." right={<Status color={C.blue}>Try again</Status>} onPress={() => connect(personaId)} />
        </Sheet>
      ) : null}
      <Heading>Conversations</Heading>
      {conversations.length || asked.length ? (
        <Sheet>
          {conversations.map((c, i) => {
            const time = when(c.last, now);
            return (
              <Row
                key={c.agency}
                first={i === 0}
                minHeight={66}
                label={`${c.name}. ${c.line}. ${time}.${c.unread ? ` ${c.unread} new.` : ''}`}
                left={<Mark name={MARKS[c.agency]} size={40} />}
                title={c.name}
                sub={c.line.length > 58 ? `${c.line.slice(0, 56)}…` : c.line}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 3 }}>
                    <Txt style={type(12.5, 16, c.unread ? 600 : 400, c.unread ? C.blue : C.ink2)}>{c.unread ? `${c.unread} new` : time}</Txt>
                    {chevron}
                  </View>
                }
                onPress={() => openNotice(c)}
              />
            );
          })}
          {asked.length ? <Row first={!conversations.length} minHeight={62} left={<IconTile name="chat" />} title="Your questions" sub={asked.at(-1)!.text} right={chevron} onPress={openAsk} /> : null}
        </Sheet>
      ) : (
        <Sheet>
          <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing yet. When an agency you use has news for you, it shows up here.</Txt>
        </Sheet>
      )}
      <Heading>Try asking</Heading>
      <Sheet>
        {EXAMPLES.slice(1).map((q, i) => (
          <Row key={q} first={i === 0} minHeight={52} title={q} right={chevron} onPress={() => start(q)} />
        ))}
      </Sheet>
      <Sheet mt={10}>
        <Row first minHeight={54} left={<IconTile name="mail" size={32} />} title="Notification settings" right={chevron} onPress={() => router.push('/notification-settings')} />
      </Sheet>
      <Note>Agencies write to you here through Login.gov, which carries their messages and cannot read them.</Note>
    </Screen>
  );
}
