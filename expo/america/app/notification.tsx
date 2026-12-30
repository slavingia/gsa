import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { Heading, Icon, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { canReply, read, reply } from '../../src/notify/device';
import { agency, kind, MARKS, SCREENS } from '../../src/notify/directory';
import { useNotices } from '../../src/notify/inbox';
import { when } from '../../src/notify/model';
import { failNotice, unlockNotice } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

function Fact({ icon, children }: { icon: 'check' | 'info' | 'lock' | 'clock'; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start' }}>
      <View style={{ marginTop: 2 }}>
        <Icon name={icon} size={16} sw={2.2} color={icon === 'check' ? C.green : C.ink2} />
      </View>
      <Txt style={[type(13.5, 19, 400, C.ink2), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}

/** One notice. Its words stay sealed until the phone’s face check passes, then this phone’s key opens them. */
export default function NotificationScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const notice = useNotices().find((n) => n.id === id);
  const face = useFaceGate(true);
  const [now] = useState(Date.now);
  const [sent, setSent] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [unsent, setUnsent] = useState(false);
  if (!notice || notice.opens) return <Redirect href="/inbox" />;
  const from = agency(notice.agency);
  const name = from?.name ?? 'America';
  const { body } = notice;
  const locked = !body && !notice.failed;
  const unlock = async () => {
    face.passed();
    try {
      const opened = await read(notice);
      unlockNotice(notice.id, opened.body, opened.removed);
    } catch {
      failNotice(notice.id);
    }
  };
  const asks = !!(body?.ask && canReply(notice) && from?.templates[notice.template]?.documents);
  const answers = body && canReply(notice) && !asks ? from?.templates[notice.template]?.replies ?? [] : [];
  const answer = async (words: string) => {
    setSending(words);
    setUnsent(false);
    try {
      await reply(notice, words);
      setSent(words);
    } catch {
      setUnsent(true);
    }
    setSending(null);
  };
  const action = body?.action;
  const act = () => {
    if (!action) return;
    const screen = SCREENS[action.url];
    if (screen) router.push(screen);
    else Linking.openURL(action.url);
  };
  return (
    <Screen
      title={name}
      nav="back"
      lead={locked ? 'Sealed until this phone unlocks it.' : notice.failed ? 'Nothing was opened.' : 'Only this phone could open this.'}
      scrollLabel="Notification"
      overlay={locked && face.asking ? <FaceCheck onPassed={unlock} onCancel={face.cancel} /> : null}
      actions={
        locked ? (face.stopped ? <Button primary label={`Open with ${UNLOCK}`} onPress={face.ask} /> : null) : (
          <>
            {asks ? <Button primary label={body?.ask?.documents.length === 1 ? 'Send the document' : 'Send the documents'} onPress={() => router.push({ pathname: '/notification-send', params: { id: notice.id } })} /> : null}
            {action && !asks ? <Button primary label={action.label} onPress={act} /> : null}
            <Button label={notice.reported ? 'You reported this' : 'I wasn’t expecting this'} onPress={() => router.push({ pathname: '/notification-report', params: { id: notice.id } })} />
          </>
        )
      }>
      <Sheet mt={10} style={{ padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Mark name={MARKS[notice.agency]} size={44} />
          <View style={{ flex: 1 }}>
            <Txt style={type(16, 21, 700)}>{name}</Txt>
            <Txt style={type(13.5, 18, 400, C.ink2)}>{`${kind(notice.category).title} · ${when(notice.at, now)}`}</Txt>
          </View>
        </View>
        {body ? (
          <View style={{ gap: 8 }}>
            <Txt accessibilityRole="header" aria-level={2} style={type(21, 27, 700)}>{body.title}</Txt>
            <Txt style={type(16, 23, 400, C.body)}>{body.text}</Txt>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Txt accessibilityRole="header" aria-level={2} style={type(21, 27, 700)}>{notice.failed ? 'This couldn’t be opened' : notice.title}</Txt>
            <Txt style={type(16, 23, 400, C.body)}>
              {notice.failed ? `It wasn’t sealed for this phone, or it wasn’t signed by ${name}. Nothing in it was shown.` : face.note ?? 'The rest is sealed. Look at your phone to read it.'}
            </Txt>
          </View>
        )}
        {asks && body?.ask ? (
          <View style={{ gap: 6, paddingTop: 12, borderTopWidth: 1, borderColor: C.hair }}>
            {body.ask.documents.map((d) => <Fact key={d.id} icon="info">{d.label}</Fact>)}
            <Fact icon="lock">You sign once, with Face ID, for all of them.</Fact>
          </View>
        ) : null}
        <View style={{ gap: 7, paddingTop: 12, borderTopWidth: 1, borderColor: C.hair }}>
          {body ? <Fact icon="check">{`Signed by ${name} and checked on this phone.`}</Fact> : <Fact icon="lock">America carried it and could not read it.</Fact>}
          {notice.removed ? <Fact icon="info">{`A link to ${notice.removed} was removed. ${name} can only link to ${from?.domains[0] ?? 'its own site'}.`}</Fact> : null}
          {body && notice.receipt ? <Fact icon="clock">{`${name} is told that you opened this, so it knows whether to mail you.`}</Fact> : null}
          {body && !notice.receipt ? <Fact icon="lock">{`${name} is not told whether you opened this.`}</Fact> : null}
        </View>
      </Sheet>
      {answers.length ? (
        <>
          <Heading>{sent ? `Sent to ${name}` : `Answer ${name}`}</Heading>
          {sent ? (
            <Sheet style={{ padding: 16, gap: 8 }}>
              <Txt style={type(16, 22, 600)}>{sent}</Txt>
              <Fact icon="lock">{`Sealed to ${name}’s key and signed by this phone. America carried it and could not read it.`}</Fact>
            </Sheet>
          ) : (
            <Sheet style={{ overflow: 'hidden' }}>
              {answers.map((words, i) => (
                <Row key={words} first={i === 0} minHeight={52} title={words} right={sending === words ? <Status color={C.ink2}>Sending</Status> : undefined} onPress={sending ? undefined : () => answer(words)} />
              ))}
            </Sheet>
          )}
          {unsent ? <Note>{`It didn’t send. ${name} can still be reached the way its letter says.`}</Note> : null}
          {!sent ? <Note>{`Only ${name} can open your answer.`}</Note> : null}
        </>
      ) : null}
    </Screen>
  );
}
