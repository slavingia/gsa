import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FaceCheck } from '../../src/components/face-check';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Note, Sheet, Txt } from '../../src/components/ui';
import { THREAD_AGENCY } from '../../src/notify/threads';
import { readThread, replyTo, useWallet } from '../../src/store';
import { LIFT, onPage } from '../../src/look';
import { C, type } from '../../src/theme';

/** A conversation with an agency. It opens after the face check, and a reply is picked, never typed. */
export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const thread = useWallet().threads.find((t) => t.id === id);
  const [open, setOpen] = useState(false);
  if (!thread) return <Redirect href="/notifications" />;
  const name = THREAD_AGENCY[thread.agency];
  const unlock = () => {
    setOpen(true);
    readThread(thread.id);
  };
  return (
    <Screen
      title={name}
      nav="back"
      lead={!open ? 'Look at your phone to read it.' : thread.choices ? 'Pick a reply. There is nothing to type.' : `${name} has your answer.`}
      scrollLabel="Conversation"
      reveal={thread.messages.length - 1}
      overlay={open ? null : <FaceCheck onPassed={unlock} />}
      actions={open && thread.choices ? thread.choices.map((choice, i) => <Button key={choice.label} label={choice.label} onPress={() => replyTo(thread.id, i)} sound="send" />) : null}>
      {open ? (
        <View accessibilityLiveRegion="polite" style={{ marginHorizontal: 20, marginTop: 12, gap: 10 }}>
          {thread.messages.map((m, i) => {
            const you = m.from === 'you';
            return (
              <View key={i} style={{ alignSelf: you ? 'flex-end' : 'flex-start', maxWidth: '86%', gap: 4 }}>
                <Txt style={[onPage(12.5, 16, 600, 'quiet'), { textAlign: you ? 'right' : 'left', marginHorizontal: 6 }]}>{you ? 'You' : name}</Txt>
                {/* As America.gov sets a conversation: what you said in a pale bubble, what came back on white. */}
                <View style={[{ borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12 }, you ? { backgroundColor: '#ECE9E1' } : { backgroundColor: '#FFFFFF', boxShadow: `0px 0px 0px 1px rgba(13,20,36,0.06), ${LIFT}` }]}>
                  <Txt style={type(16, 23, 400, C.ink)}>{m.text}</Txt>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Sheet mt={12}><Txt style={[type(16, 22, 600), { padding: 18 }]}>{thread.title}</Txt></Sheet>
      )}
      <Note>{`${name} will never ask here for a password, a code or a Social Security number.`}</Note>
    </Screen>
  );
}
