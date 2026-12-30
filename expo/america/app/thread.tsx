import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Note, Sheet, Txt } from '../../src/components/ui';
import { THREAD_AGENCY } from '../../src/notify/threads';
import { readThread, replyTo, useWallet } from '../../src/store';
import { look, onPage } from '../../src/look';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

/** A conversation with an agency. It opens after the face check, and a reply is picked, never typed. */
export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const thread = useWallet().threads.find((t) => t.id === id);
  const [open, setOpen] = useState(false);
  const face = useFaceGate(true);
  if (!thread) return <Redirect href="/inbox" />;
  const name = THREAD_AGENCY[thread.agency];
  const unlock = () => {
    face.passed();
    setOpen(true);
    readThread(thread.id);
  };
  return (
    <Screen
      title={name}
      nav="back"
      lead={!open ? face.note ?? 'Look at your phone to read it.' : thread.choices ? 'Pick a reply. There is nothing to type.' : `${name} has your answer.`}
      scrollLabel="Conversation"
      reveal={thread.messages.length - 1}
      overlay={!open && face.asking ? <FaceCheck onPassed={unlock} onCancel={face.cancel} /> : null}
      actions={!open ? (face.stopped ? <Button primary label={`Open with ${UNLOCK}`} onPress={face.ask} /> : null) : thread.choices ? thread.choices.map((choice, i) => <Button key={choice.label} label={choice.label} onPress={() => replyTo(thread.id, i)} sound="send" />) : null}>
      {open ? (
        <View accessibilityLiveRegion="polite" style={{ marginHorizontal: 20, marginTop: 12, gap: 10 }}>
          {thread.messages.map((m, i) => {
            const you = m.from === 'you';
            return (
              <View key={i} style={{ alignSelf: you ? 'flex-end' : 'flex-start', maxWidth: '86%', gap: 4 }}>
                <Txt style={[onPage(12.5, 16, 600, 'quiet'), { textAlign: you ? 'right' : 'left', marginHorizontal: 6 }]}>{you ? 'You' : name}</Txt>
                {/* As America.gov sets a conversation: what you said in a pale bubble, what came back on white. */}
                <View style={[{ borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12 }, you ? { backgroundColor: look().wash } : { backgroundColor: look().sheet, boxShadow: `0px 0px 0px 1px ${look().rim}, ${look().lift}` }]}>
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
