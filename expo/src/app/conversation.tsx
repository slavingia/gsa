import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { AskBox, Heard, Said, TextLink, visit } from '../components/chat';
import { FaceCheck } from '../components/face-check';
import { Toggle, Waiting } from '../components/controls';
import { Screen } from '../components/screen';
import { chevron, Note, Row, Sheet, Txt } from '../components/ui';
import { EXAMPLES, type Answer } from '../notify/assistant';
import { read, saveAlerts } from '../notify/device';
import { agency as known, kind, SCREENS, type Agency } from '../notify/directory';
import { actOn, openNotice, useConversations, type Listed } from '../notify/inbox';
import { when, type Reply } from '../notify/model';
import { ask, say } from '../notify/talk';
import { alertsNow, clearTurns, failNotice, seeNotice, setAlerts, unlockNotice, unseal, useWallet } from '../store';
import { C, type } from '../theme';

const SENT: Record<Reply['state'], (name: string) => string> = {
  sending: () => 'Sending…',
  sent: (name) => `Sent, sealed to ${name}`,
  received: (name) => `Received by ${name}`,
  failed: () => 'Not sent. Try again.',
};

function Message({ notice, name, domain, now, onChoose }: { notice: Listed; name: string; domain: string; now: number; onChoose?: (text: string) => void }) {
  const { body } = notice;
  const action = body?.action;
  const act = () => {
    if (!action) return;
    const screen = SCREENS[action.url];
    if (screen) router.push(screen);
    else visit(action.url);
  };
  const sealed = !body && !notice.failed && !notice.opens;
  return (
    <Heard>
      <Txt style={type(12.5, 16, 500, C.ink2)}>{`${kind(notice.category).title} · ${when(notice.at, now)}`}</Txt>
      <Txt accessibilityRole="header" aria-level={2} style={type(17, 23, 700)}>{body?.title ?? (notice.failed ? 'This couldn’t be opened' : notice.title)}</Txt>
      {body ? <Txt style={type(15.5, 22, 400, '#2A3344')}>{body.text}</Txt> : null}
      {sealed ? <Txt style={type(15.5, 22, 400, '#2A3344')}>The rest is sealed. Look at your phone to read it.</Txt> : null}
      {notice.failed ? <Txt style={type(15.5, 22, 400, '#2A3344')}>{`It wasn’t sealed for this phone, or it wasn’t signed by ${name}. Nothing in it was shown.`}</Txt> : null}
      {action ? <TextLink label={action.label} onPress={act} /> : null}
      {onChoose ? body?.choices?.map((choice) => <TextLink key={choice} label={choice} says={`Reply: ${choice}`} onPress={() => onChoose(choice)} />) : null}
      {notice.opens ? <TextLink label={notice.opens === 'session' ? 'Review this sign-in' : 'Start the review'} onPress={() => actOn(notice)} /> : null}
      {body ? <Txt style={type(12.5, 17, 400, C.ink2)}>{`Signed by ${name} and checked on this phone.${notice.receipt ? ` ${name} is told that you opened this.` : ''}`}</Txt> : null}
      {notice.removed ? <Txt style={type(12.5, 17, 400, C.ink2)}>{`A link to ${notice.removed} was removed. ${name} can only link to ${domain}.`}</Txt> : null}
    </Heard>
  );
}

function WithAgency({ from }: { from: Agency }) {
  const conversation = useConversations().find((c) => c.agency === from.id);
  const { unsealed, closedThreads, alerts } = useWallet();
  const [now] = useState(Date.now);
  const started = useRef(new Set<string>());
  const notices = conversation?.notices ?? [];
  const open = unsealed.includes(from.id);
  const locked = notices.filter((n) => !n.opens && !n.body && !n.failed);
  const waiting = locked.map((n) => n.id).join(' ');
  const all = notices.map((n) => n.id).join(' ');

  useEffect(() => {
    if (!open) return;
    for (const notice of locked) {
      if (started.current.has(notice.id)) continue;
      started.current.add(notice.id);
      read(notice).then((opened) => unlockNotice(notice.id, opened.body, opened.removed), () => failNotice(notice.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, waiting]);
  useEffect(() => {
    for (const notice of notices) if (!notice.read) seeNotice(notice.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all]);

  if (!conversation) return <Redirect href="/chat" />;
  const { name } = conversation;
  const latest = [...notices].reverse().find((n) => n.thread);
  const closed = !!latest?.thread && closedThreads.includes(latest.thread);
  const thread = latest?.thread && !closed ? latest.thread : null;
  const reportable = [...notices].reverse().find((n) => !n.opens);
  const items = [...notices.map((notice) => ({ at: notice.at, notice, reply: null })), ...conversation.replies.map((reply) => ({ at: reply.at, notice: null, reply }))].sort((a, b) => a.at - b.at);
  const last = items.at(-1)?.notice;
  const asking = last?.thread === thread ? last : null;
  const muted = alerts.muted[from.id] === true;
  return (
    <Screen
      title={name}
      nav="back"
      lead={!open && locked.length ? 'Sealed until this phone unlocks it.' : from.id === 'login' ? 'About your Login.gov account.' : `Only you and ${name} can read this.`}
      scrollLabel="Conversation"
      reveal={items.length}
      overlay={!open && locked.length ? <FaceCheck onPassed={() => unseal(from.id)} /> : null}
      actions={thread && open ? <AskBox label={`Reply to ${name}`} placeholder="Write a reply" send="Send reply" onSend={(text) => say(from.id, thread, text)} /> : null}>
      {items.map(({ notice, reply }) =>
        notice ? <Message key={notice.id} notice={notice} name={name} domain={from.domains[0]} now={now} onChoose={thread && notice.id === asking?.id ? (text) => say(from.id, thread, text) : undefined} /> : <Said key={reply.id} text={reply.text} status={SENT[reply.state](name)} />,
      )}
      {closed ? <Note>{`${name} closed this conversation. You can still read it.`}</Note> : null}
      {thread ? <Note>{`Your reply is sealed to ${name}’s key. Login.gov carries it and cannot read it. Never send a password or a sign-in code: no agency will ask for one here.`}</Note> : null}
      {!thread && !closed && from.id !== 'login' ? <Note>{`You can reply when ${name} asks you something.`}</Note> : null}
      {from.id === 'login' ? null : (
        <Sheet mt={12}>
          <Row
            first
            minHeight={60}
            title={`Mute ${name}`}
            sub={muted ? 'Messages arrive here without a sound or a banner' : 'Messages can alert you'}
            right={
              <Toggle
                label={`Mute ${name}`}
                value={muted}
                onChange={(on) => {
                  setAlerts((a) => ({ ...a, muted: { ...a.muted, [from.id]: on } }));
                  saveAlerts(alertsNow());
                }}
              />
            }
          />
          {reportable ? <Row minHeight={54} title={reportable.reported ? 'You reported this' : 'I wasn’t expecting this'} right={chevron} onPress={() => router.push({ pathname: '/notification-report', params: { id: reportable.id } })} /> : null}
        </Sheet>
      )}
    </Screen>
  );
}

function Examples() {
  return (
    <View>
      {EXAMPLES.map((q) => (
        <TextLink key={q} label={q} says={`Ask: ${q}`} onPress={() => ask(q)} />
      ))}
    </View>
  );
}

function Answered({ answer, talking }: { answer: Answer | null; talking: string[] }) {
  if (!answer) {
    return (
      <Heard>
        <Txt style={type(15.5, 22, 400, '#2A3344')}>I only have answers written for a few questions so far. Try one of these.</Txt>
        <Examples />
      </Heard>
    );
  }
  const { step } = answer;
  const shown = step && ('opens' in step || talking.includes(step.with)) ? step : null;
  return (
    <Heard>
      <Txt style={type(15.5, 22, 400, '#2A3344')}>{answer.text}</Txt>
      {answer.steps?.map((line, i) => (
        <View key={line} style={{ flexDirection: 'row', gap: 8 }}>
          <Txt style={type(15.5, 22, 700)}>{`${i + 1}.`}</Txt>
          <Txt style={[type(15.5, 22, 400, '#2A3344'), { flex: 1 }]}>{line}</Txt>
        </View>
      ))}
      <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingTop: 8 }}>
        <Txt style={type(12.5, 16, 600, C.ink2)}>From official sources</Txt>
        {answer.sources.map((s) => (
          <TextLink key={s.url} label={s.label} says={`Source: ${s.label}`} onPress={() => visit(s.url)} />
        ))}
      </View>
      {shown ? (
        <View style={{ borderWidth: 1, borderColor: C.hair, borderRadius: 14, padding: 12, gap: 2, backgroundColor: '#F4F7FC' }}>
          <Txt style={type(15.5, 21, 700)}>{shown.label}</Txt>
          <Txt style={type(13.5, 19, 400, C.ink2)}>{shown.about}</Txt>
          <TextLink label="Continue" says={shown.label} onPress={() => ('opens' in shown ? router.push(shown.opens) : openNotice({ agency: shown.with }))} />
        </View>
      ) : null}
    </Heard>
  );
}

function Assistant() {
  const { turns } = useWallet();
  const talking = useConversations().map((c) => c.agency);
  const pending = turns.at(-1)?.from === 'person';
  return (
    <Screen title="Ask" nav="back" lead="Every answer links to the official page." scrollLabel="Conversation" reveal={turns.length} actions={<AskBox label="Ask anything" placeholder="Ask anything…" send="Ask" onSend={ask} />}>
      {turns.length === 0 ? (
        <Heard>
          <Txt style={type(15.5, 22, 400, '#2A3344')}>Ask in your own words. Here are a few to start with.</Txt>
          <Examples />
        </Heard>
      ) : null}
      {turns.map((turn) => (turn.from === 'person' ? <Said key={turn.id} text={turn.text} /> : <Answered key={turn.id} answer={turn.answer} talking={talking} />))}
      {pending ? (
        <Heard>
          <View accessible accessibilityLabel="Finding the answer" style={{ alignItems: 'flex-start' }}>
            <Waiting color={C.ink2} />
          </View>
        </Heard>
      ) : null}
      <Note>What you ask here is not kept. It is gone when you close the app. Messages from agencies stay in their own conversations.</Note>
      {turns.length ? (
        <Sheet mt={8}>
          <Row first minHeight={52} title="Clear these questions" right={chevron} onPress={clearTurns} />
        </Sheet>
      ) : null}
    </Screen>
  );
}

export default function ConversationScreen() {
  const { with: who } = useLocalSearchParams<{ with?: string }>();
  if (who === 'ask') return <Assistant />;
  const from = known(who ?? '');
  return from ? <WithAgency from={from} /> : <Redirect href="/chat" />;
}
