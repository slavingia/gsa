import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskBox, Heard, Said } from '../components/chat';
import { Tap } from '../components/motion';
import { chevron, Icon, Seal, Txt } from '../components/ui';
import { C, type } from '../theme';
import { initial, shown, SIGN_OUT, type Form, type Link, type Page, type Submit, type Turn, type Typed } from './pages';
import { Hall } from './door';
import { SenderSeal } from './marks';
import { canPick, deliver, pick } from './files';
import { threadsOf, type Card, type Line, type Mail, type Member, type Messenger, type Room, type Said as Note } from './messages';
import { Alert } from './ui';


function Chip({ link, onPress }: { link: Link; onPress: () => void }) {
  return (
    <Tap accessibilityRole="link" accessibilityLabel={link.label ?? link.text} onPress={onPress} scale={0.98} style={{ minHeight: 46, borderRadius: 14, backgroundColor: '#EDF2FA', borderWidth: 1, borderColor: 'rgba(20,33,61,0.08)', paddingLeft: 14, paddingRight: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Txt style={[type(15.5, 20, 600, C.navy), { flex: 1 }]}>{link.text}</Txt>
      {chevron}
    </Tap>
  );
}

const STATE = { sending: 'Sending', sent: 'Sent, sealed', received: 'Received', failed: 'Not sent. Try again.' };
const QUIET = [type(13.5, 18, 600, '#DCE6F7'), { textAlign: 'center' as const, marginTop: 14, marginHorizontal: 24 }];

function Letter({ card }: { card: Card }) {
  const { words } = card;
  return (
    <View>
      <View accessibilityLabel={`Message from ${card.from}`} style={{ marginLeft: 16, marginRight: 40, marginTop: 10, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 14, gap: 8 }}>
        {words.title ? <Txt style={type(17, 22, 700)}>{words.title}</Txt> : null}
        <Txt accessibilityLabel={`${card.from} said: ${words.text}`} style={type(16, 22, 400)}>{words.text}</Txt>
        {words.link ? (
          <View accessible accessibilityLabel={`${words.link.label}, at ${words.link.address}`} style={{ gap: 1 }}>
            <Txt style={type(15, 20, 600)}>{words.link.label}</Txt>
            <Txt selectable style={type(13.5, 18, 500, C.ink2)}>{words.link.address}</Txt>
          </View>
        ) : null}
        {words.dropped ? <Txt style={type(13.5, 18, 500, C.red)}>{`A link to ${words.dropped} was removed. It is not one of this sender’s sites.`}</Txt> : null}
      </View>
      {card.replies.map((reply) => (
        <Said key={reply.id} text={reply.text} status={STATE[reply.state]} />
      ))}
    </View>
  );
}

function Initial({ name, size = 38 }: { name: string; size?: number }) {
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' }}>
      <Txt allowFontScaling={false} style={type(size * 0.4, size * 0.52, 700, '#FFFFFF')}>{name.slice(0, 1).toUpperCase()}</Txt>
    </View>
  );
}

function Round({ label, expanded, dot, onPress, children }: { label: string; expanded?: boolean; dot?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={expanded === undefined ? undefined : { expanded }} hitSlop={8} scale={0.9} onPress={onPress} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' }}>
      {children}
      {dot ? <View style={{ position: 'absolute', right: -1, top: -1, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFBE2E', borderWidth: 2, borderColor: '#1B2A4E' }} /> : null}
    </Tap>
  );
}

function Popover({ side, top, onClose, children }: { side: 'left' | 'right'; top: number; onClose: () => void; children: ReactNode }) {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <Tap accessibilityRole="button" accessibilityLabel="Close menu" scale={1} sound={null} hap={null} onPress={onClose} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(3,8,24,0.38)' }} />
      <ScrollView accessibilityRole="menu" style={{ position: 'absolute', [side]: 16, top, bottom: 24, width: 300, maxWidth: '92%' }} contentContainerStyle={{ borderRadius: 20, backgroundColor: '#FFFFFF', overflow: 'hidden', boxShadow: '0 18px 40px rgba(2,8,26,0.45)' }}>
        {children}
      </ScrollView>
    </View>
  );
}

function Item({ title, first, danger, label, onPress }: { title: string; first: boolean; danger?: boolean; label?: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label ?? title} scale={1} highlight="rgba(20,33,61,0.07)" sound={danger ? 'back' : 'tap'} onPress={onPress}>
      <View style={{ marginLeft: 16, paddingRight: 14, minHeight: 50, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt style={[type(16, 21, 600, danger ? C.red : C.ink), { flex: 1 }]}>{title}</Txt>
        {danger ? null : chevron}
      </View>
    </Tap>
  );
}

const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const sized = (bytes: number) => (bytes < 1024 ? `${bytes} bytes` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

function Seals({ members, size = 30 }: { members: Member[]; size?: number }) {
  return (
    <View aria-hidden style={{ flexDirection: 'row' }}>
      {members.slice(0, 3).map((member, at) => (
        <View key={member.agency} style={{ marginLeft: at ? -size * 0.3 : 0, borderRadius: size / 2, borderWidth: 2, borderColor: 'transparent' }}>
          <SenderSeal sender={member} size={size} />
        </View>
      ))}
    </View>
  );
}

function Small({ label, name, danger, busy, onPress }: { label: string; name?: string; danger?: boolean; busy?: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={name ?? label} accessibilityState={{ busy: !!busy }} disabled={busy} scale={0.96} onPress={onPress} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center', alignSelf: 'flex-start', borderWidth: 1.5, borderColor: danger ? C.red : C.blue, backgroundColor: '#FFFFFF', opacity: busy ? 0.6 : 1 }}>
      <Txt style={type(15, 20, 600, danger ? C.red : C.blue)}>{label}</Txt>
    </Tap>
  );
}

function Signed({ line, room, act }: { line: Note; room: Room; act: Messenger }) {
  const [busy, setBusy] = useState<'pass' | 'open' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const others = room.members.filter((member) => member.agency !== line.sender?.agency && !line.readers.includes(member.agency));
  const readers = room.members.filter((member) => line.readers.includes(member.agency)).map((member) => member.from);
  const run = async (kind: 'pass' | 'open', job: () => Promise<boolean>, problem: string) => {
    setBusy(kind);
    setFailed(null);
    const ok = await job();
    setBusy(null);
    if (!ok) setFailed(problem);
  };
  const file = line.file;
  const open = file ? (
    <Small label="Open" name={`Open ${file.name}`} busy={busy === 'open'} onPress={() => run('open', async () => {
      const got = await act.fetchFile(room.id, file);
      return got ? deliver(got) : false;
    }, 'The file could not be opened, or it is not the file that was signed.')} />
  ) : null;
  if (line.mine) {
    return (
      <View>
        <Said text={file ? `${line.text ? `${line.text}\n` : ''}File: ${file.name}, ${sized(file.size)}` : line.text} status={readers.length ? `Signed by this phone. Sealed to ${listed(readers)}` : 'Signed by this phone'} />
        {file ? <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginRight: 16, marginTop: 6 }}>{open}</View> : null}
      </View>
    );
  }
  const sender = line.sender!;
  return (
    <View accessibilityLabel={`Message from ${sender.from}, signature checked`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 20, marginTop: 14 }}>
        <SenderSeal sender={sender} size={22} />
        <Txt style={type(12.5, 16, 600, '#DCE6F7')}>{sender.from}</Txt>
        <Seal size={14} fill="#FFFFFF" check={C.navy} />
        <Txt style={type(12.5, 16, 500, '#DCE6F7')}>Signature checked</Txt>
      </View>
      <View style={{ marginLeft: 16, marginRight: 40, marginTop: 6, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 14, gap: 10 }}>
        {line.facts ? <Txt style={type(13, 17, 700, C.blue)}>SIGNED STATEMENT</Txt> : null}
        {line.text ? <Txt accessibilityLabel={`${sender.from} said: ${line.text}`} style={type(16, 22, 400)}>{line.text}</Txt> : null}
        {line.facts ? (
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.hair }}>
            {line.facts.map((fact, at) => (
              <View key={fact.label} accessible accessibilityLabel={`${fact.label}: ${fact.value}`} style={{ paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: at ? 1 : 0, borderColor: C.hair }}>
                <Txt style={type(12.5, 16, 500, C.ink2)}>{fact.label}</Txt>
                <Txt style={type(15.5, 21, 600)}>{fact.value}</Txt>
              </View>
            ))}
          </View>
        ) : null}
        {file ? (
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.hair, paddingHorizontal: 12, paddingVertical: 10, gap: 8 }}>
            <View accessible accessibilityLabel={`File: ${file.name}, ${sized(file.size)}`}>
              <Txt style={type(15.5, 21, 600)}>{file.name}</Txt>
              <Txt style={type(13, 17, 500, C.ink2)}>{`${sized(file.size)}. Signed with this message.`}</Txt>
            </View>
            {open}
          </View>
        ) : null}
        {line.quotes ? <Txt style={type(13.5, 18, 500, line.quotes.found ? C.ink2 : C.red)}>{line.quotes.found ? `Refers to the message ${line.quotes.from} signed on ${line.quotes.date}, which is in this conversation.` : `Refers to a message from ${line.quotes.from} that is not in this conversation.`}</Txt> : null}
        {line.held ? <Txt style={type(13.5, 18, 600, C.ink2)}>Only you can read this so far.</Txt> : readers.length && (line.facts || file) ? <Txt style={type(13.5, 18, 500, C.ink2)}>{`${listed(readers)} can read this${line.via ? ', because you sent it on' : ''}.`}</Txt> : null}
        {(line.held || line.facts || file) && others.length ? (
          <Small label={`Send to ${listed(others.map((member) => member.from))}`} busy={busy === 'pass'} onPress={() => run('pass', () => act.pass(room.id, line.seq), 'It could not be sent on. Try again.')} />
        ) : null}
        {failed ? <Txt accessibilityLiveRegion="polite" style={type(13.5, 18, 600, C.red)}>{failed}</Txt> : null}
      </View>
    </View>
  );
}

function People({ members, others, earlier, grouped, act, target, onDone }: { members: Member[]; others: Member[]; earlier: Note[]; grouped: boolean; act: Messenger; target: string; onDone: (room: string | null) => void }) {
  const [adding, setAdding] = useState<Member | null>(null);
  const [share, setShare] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (job: () => Promise<string | null | boolean>) => {
    setBusy(true);
    setFailed(false);
    const result = await job();
    setBusy(false);
    if (!result) return setFailed(true);
    onDone(typeof result === 'string' ? result : null);
  };
  if (adding) {
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <Txt accessibilityRole="header" aria-level={2} style={type(18, 23, 700)}>{`Add ${adding.from}?`}</Txt>
        <Txt style={type(15, 21, 400)}>{grouped ? `${adding.from} will be able to read what is sent here from now on, and to write here. It will not see earlier messages unless you choose them.` : `A new conversation starts with ${listed([...members.map((member) => member.from), adding.from])}. Each can read what is sent in it and write in it. Nothing from your earlier messages with ${members[0]?.from} goes into it.`}</Txt>
        {grouped && earlier.length ? (
          <View accessibilityRole="list" accessibilityLabel="Earlier messages to share" style={{ gap: 6 }}>
            <Txt style={type(13, 17, 600, C.ink2)}>Earlier messages, none shared unless ticked</Txt>
            {earlier.map((line) => {
              const on = share.includes(line.seq);
              const words = `${line.mine ? 'You' : line.sender?.from}: ${line.text || line.file?.name || 'Signed statement'}`;
              return (
                <Tap key={line.seq} accessibilityRole="checkbox" accessibilityLabel={`Share with ${adding.from}: ${words}`} accessibilityState={{ checked: on }} scale={1} onPress={() => setShare(on ? share.filter((seq) => seq !== line.seq) : [...share, line.seq])} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? C.blue : C.ink2, backgroundColor: on ? C.blue : '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="check" size={14} sw={3} color="#FFFFFF" /> : null}</View>
                  <Txt numberOfLines={2} style={[type(14.5, 19, 400), { flex: 1 }]}>{words}</Txt>
                </Tap>
              );
            })}
          </View>
        ) : null}
        {failed ? <Txt accessibilityLiveRegion="polite" style={type(13.5, 18, 600, C.red)}>That did not work. Nothing changed.</Txt> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Small label={`Add ${adding.from}`} busy={busy} onPress={() => run(() => (grouped ? act.add(target, adding.agency, share) : act.start(target, adding.agency)))} />
          <Small label="Cancel" onPress={() => setAdding(null)} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ paddingVertical: 8 }}>
      <Txt accessibilityRole="header" aria-level={2} style={[type(13, 17, 700, C.ink2), { paddingHorizontal: 16, paddingVertical: 8 }]}>IN THIS CONVERSATION</Txt>
      <View style={{ paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' }}>
        <Txt style={type(16, 21, 600)}>You</Txt>
      </View>
      {members.map((member) => (
        <View key={member.agency} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56, borderTopWidth: 1, borderColor: C.hair }}>
          <SenderSeal sender={member} size={34} />
          <Txt style={[type(16, 21, 600), { flex: 1 }]}>{member.from}</Txt>
          {grouped && members.length > 1 ? <Small danger label="Remove" name={`Remove ${member.from}`} busy={busy} onPress={() => run(() => act.remove(target, member.agency))} /> : null}
        </View>
      ))}
      {others.length ? <Txt accessibilityRole="header" aria-level={2} style={[type(13, 17, 700, C.ink2), { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 }]}>ADD AN AGENCY</Txt> : null}
      {others.map((other) => (
        <Item key={other.agency} first={false} title={other.from} label={`Add ${other.from}`} onPress={() => setAdding(other)} />
      ))}
      {failed ? <Txt accessibilityLiveRegion="polite" style={[type(13.5, 18, 600, C.red), { padding: 16 }]}>That did not work. Nothing changed.</Txt> : null}
    </View>
  );
}

type Props = {
  page: Page;
  turns: Turn[];
  opened?: string | null;
  mail: Mail;
  act: Messenger;
  thread: string | null;
  busy: boolean;
  error: string | null;
  onSend: (form: Form, typed: Typed, submit?: Submit) => void;
  onOpen: (link: Link) => void;
  onThread: (key: string | null) => void;
};

export function Chat({ page, turns, mail, act, thread, busy, error, opened, onSend, onOpen, onThread }: Props) {
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState<'account' | 'threads' | 'people' | null>(opened === 'account' || opened === 'threads' || opened === 'people' ? opened : null);
  const [note, setNote] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const threads = threadsOf(mail.cards);
  const here = threads.find((each) => each.agency === thread) ?? null;
  const room = mail.rooms.find((each) => each.id === thread) ?? null;
  const rows = [
    ...mail.rooms.map((each) => ({ key: each.id, members: each.members, name: each.members.length === 1 ? `${each.members[0].from}, started by you` : listed(each.members.map((member) => member.from)), last: each.last, unread: each.unread, at: each.lines.at(-1)?.at ?? 0 })),
    ...threads.map((each) => ({ key: each.agency, members: [{ agency: each.agency, from: each.from }], name: each.from, last: each.last, unread: each.unread, at: each.cards.at(-1)?.at ?? 0 })),
  ].sort((a, b) => b.at - a.at);
  const senders = [...new Map(rows.flatMap((each) => each.members).filter((member) => member.agency !== 'login').map((member) => [member.agency, member])).values()];
  const waiting = rows.filter((each) => each.unread && each.key !== thread);
  const current = rows.find((each) => each.key === thread) ?? null;
  const leave = page.forms.find((form) => form.id === SIGN_OUT) ?? null;
  const ask = page.forms.find((form) => form !== leave && form.fields.filter(shown).length === 1) ?? null;
  const box = ask?.fields.find(shown) ?? null;
  const said = error ?? page.alert;
  const letter = (page.email ?? '?').slice(0, 1).toUpperCase();
  const sent = mail.cards.reduce((count, card) => count + card.replies.length, 0);
  const top = Math.max(insets.top, 10) + 56;
  const length = room?.lines.length ?? 0;
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, [turns.length, mail.cards.length, sent, thread, length]);
  const unread = current?.unread ?? 0;
  useEffect(() => {
    if (thread && unread) act.seen(thread);
  }, [thread, unread, act]);
  const say = (text: string) => {
    if (!ask || !box || busy) return;
    const typed = initial(page);
    onSend(ask, { ...typed, values: { ...typed.values, [box.name]: text.slice(0, box.max_length ?? 1000) } }, ask.submits[0]);
  };
  const go = (key: string | null) => {
    setMenu(null);
    setNote(null);
    onThread(key);
  };
  const notes = (room?.lines ?? []).filter((line): line is Note => line.kind === 'note');
  const asked = notes.at(-1) && !notes.at(-1)!.mine ? notes.at(-1)!.choices : [];
  const write = async (text: string) => {
    if (!room) return;
    setNote(null);
    if (!(await act.write(room.id, { text }))) setNote('Your message was not sent. Try again.');
  };
  const attach = async () => {
    if (!room) return;
    const picked = await pick();
    if (!picked) return;
    setNote(picked.bytes.byteLength > 1048576 ? 'A file can be at most 1 MB.' : null);
    if (picked.bytes.byteLength <= 1048576 && !(await act.attach(room.id, picked))) setNote('The file was not sent. Try again.');
  };
  const chip = { minHeight: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' as const };
  return (
    <Hall>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 + Math.max(insets.top, 10) }}>
          {rows.length ? (
            <Round label={waiting.length ? `Conversations, ${waiting.length} with new messages` : 'Conversations'} expanded={menu === 'threads'} dot={!!waiting.length} onPress={() => setMenu(menu === 'threads' ? null : 'threads')}>
              <Icon name="chat" size={20} color="#FFFFFF" />
            </Round>
          ) : null}
          <View style={{ flex: 1, alignItems: 'center' }}>
            {current ? (
              <Tap accessibilityRole="button" accessibilityLabel={`${current.name}. Who is in this conversation`} accessibilityState={{ expanded: menu === 'people' }} scale={0.97} onPress={() => setMenu(menu === 'people' ? null : 'people')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%', minHeight: 40, paddingHorizontal: 8, borderRadius: 20 }}>
                <Seals members={current.members} size={28} />
                <Txt accessibilityRole="header" aria-level={1} numberOfLines={2} style={[type(16, 19, 700, '#FFFFFF'), { flexShrink: 1 }]}>{current.name}</Txt>
              </Tap>
            ) : null}
          </View>
          <Round label={`Account menu, ${page.email ?? ''}`} expanded={menu === 'account'} onPress={() => setMenu(menu === 'account' ? null : 'account')}>
            <Txt style={type(15, 20, 700, '#FFFFFF')}>{letter}</Txt>
          </Round>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" accessibilityLabel={current ? `Messages with ${current.name}` : 'Conversation'} contentContainerStyle={{ paddingTop: 8, paddingBottom: 16 }}>
          {room ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 4, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)' }}>
                <Seal size={18} fill="#FFFFFF" check={C.navy} />
                <Txt style={[type(13.5, 18, 600, '#FFFFFF'), { flex: 1 }]}>{`In this conversation: you, ${listed(room.members.map((member) => member.from))}. Each message is signed by its sender and was checked on this phone.`}</Txt>
              </View>
              {room.lines.map((line: Line) => (line.kind === 'note' ? <Signed key={line.seq} line={line} room={room} act={act} /> : <Txt key={line.seq} style={QUIET}>{line.text}</Txt>))}
            </>
          ) : here ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 4, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)' }}>
                <Seal size={18} fill="#FFFFFF" check={C.navy} />
                <Txt style={[type(13.5, 18, 600, '#FFFFFF'), { flex: 1 }]}>{`Every message here is signed by ${here.from} and was checked on this phone.`}</Txt>
              </View>
              {here.cards.map((card) => (
                <Letter key={card.id} card={card} />
              ))}
              {here.open ? null : <Txt style={QUIET}>{`This conversation is closed. ${here.from} will write here if there is more.`}</Txt>}
            </>
          ) : (
            <>
              {turns.map((turn, at) =>
                turn.from === 'person' ? (
                  <Said key={turn.id} text={turn.text} />
                ) : turn.from === 'notice' && !turn.actions.length ? (
                  <Txt key={turn.id} accessibilityLiveRegion="polite" style={QUIET}>{turn.text}</Txt>
                ) : (
                  <View key={turn.id}>
                    {turns[at - 1]?.from === turn.from ? null : <Txt style={[type(12.5, 16, 600, '#DCE6F7'), { marginLeft: 30, marginTop: 14, marginBottom: -4 }]}>{turn.from === 'notice' ? 'Update' : 'Assistant'}</Txt>}
                    <Heard>
                      <Txt accessibilityLabel={`${turn.from === 'notice' ? 'Update' : 'Assistant said'}: ${turn.text}`} style={type(16, 22, 400)}>{turn.text}</Txt>
                      {turn.actions.length ? (
                        <View style={{ gap: 8, marginTop: 4 }}>
                          {turn.actions.map((link, index) => (
                            <Chip key={index} link={link} onPress={() => onOpen(link)} />
                          ))}
                        </View>
                      ) : null}
                    </Heard>
                  </View>
                ),
              )}
              {waiting.map((each) => (
                <View key={each.key}>
                  <Txt style={[type(12.5, 16, 600, '#DCE6F7'), { marginLeft: 30, marginTop: 14, marginBottom: -4 }]}>Update</Txt>
                  <Heard>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Seals members={each.members} size={30} />
                      <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 400), { flex: 1 }]}>{each.members.length > 1 ? `There is a new message in your conversation with ${each.name}.` : `${each.name} sent you a message.`}</Txt>
                    </View>
                    <Chip link={{ text: 'Open it', label: `Open messages from ${each.name}`, href: '' }} onPress={() => go(each.key)} />
                  </Heard>
                </View>
              ))}
            </>
          )}
          {mail.status === 'down' ? <Txt accessibilityLiveRegion="polite" style={QUIET}>Messages from agencies cannot be reached right now.</Txt> : null}
          {mail.refused ? <Txt accessibilityLiveRegion="polite" style={QUIET}>A message could not be checked, so it is not shown.</Txt> : null}
          {note ? <Txt accessibilityLiveRegion="polite" style={QUIET}>{note}</Txt> : null}
          {said ? (
            <View style={{ marginHorizontal: 16 }}>
              <Alert>{said}</Alert>
            </View>
          ) : null}
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 8, gap: 8 }}>
          {here?.open?.words.choices.length && !here.open.replies.length ? (
            <View accessibilityRole="toolbar" accessibilityLabel="Quick replies" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {here.open.words.choices.map((choice) => (
                <Tap key={choice} accessibilityRole="button" accessibilityLabel={`Reply: ${choice}`} sound="send" hap="medium" scale={0.97} onPress={() => act.reply(here.open!.id, choice)} style={chip}>
                  <Txt style={type(15.5, 20, 600, '#FFFFFF')}>{choice}</Txt>
                </Tap>
              ))}
            </View>
          ) : null}
          {room && (asked.length || canPick) ? (
            <View accessibilityRole="toolbar" accessibilityLabel="Quick replies" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {asked.map((choice) => (
                <Tap key={choice} accessibilityRole="button" accessibilityLabel={`Reply: ${choice}`} sound="send" hap="medium" scale={0.97} onPress={() => write(choice)} style={chip}>
                  <Txt style={type(15.5, 20, 600, '#FFFFFF')}>{choice}</Txt>
                </Tap>
              ))}
              {canPick ? (
                <Tap accessibilityRole="button" accessibilityLabel="Attach a file" scale={0.97} onPress={attach} style={chip}>
                  <Txt style={type(15.5, 20, 600, '#FFFFFF')}>Attach a file</Txt>
                </Tap>
              ) : null}
            </View>
          ) : null}
          {room ? (
            <AskBox key={room.id} label={`Write to ${current?.name}`} placeholder={`To ${current?.name}, sealed`} send="Send message" onSend={write} />
          ) : here ? (
            here.open ? (
              <AskBox key={here.agency} label={`Reply to ${here.from}`} placeholder={`Reply to ${here.from}, sealed`} send="Send reply" onSend={(text) => act.reply(here.open!.id, text)} />
            ) : null
          ) : box ? (
            <AskBox label={box.label ?? page.heading} placeholder={box.hint ?? ''} send={ask?.submits[0].label ?? 'Send'} onSend={say} />
          ) : (
            <Txt style={[type(14, 19, 500, '#DCE6F7'), { textAlign: 'center' }]}>You cannot write here yet.</Txt>
          )}
        </View>
        {menu === 'threads' ? (
          <Popover side="left" top={top} onClose={() => setMenu(null)}>
            <Tap accessibilityRole="button" accessibilityLabel="Assistant" accessibilityState={{ selected: !current }} scale={1} highlight="rgba(20,33,61,0.07)" onPress={() => go(null)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, paddingVertical: 10, backgroundColor: current ? undefined : '#F3F6FB' }}>
                <View aria-hidden style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#E8EDF5', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="chat" size={20} color={C.navy} />
                </View>
                <Txt style={[type(16, 21, 600), { flex: 1 }]}>Assistant</Txt>
              </View>
            </Tap>
            {rows.map((each) => (
              <Tap key={each.key} accessibilityRole="button" accessibilityLabel={`${each.name}${each.unread ? ', new message' : ''}. ${each.last}`} accessibilityState={{ selected: each === current }} scale={1} highlight="rgba(20,33,61,0.07)" onPress={() => go(each.key)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 64, paddingVertical: 10, borderTopWidth: 1, borderColor: C.hair, backgroundColor: each === current ? '#F3F6FB' : undefined }}>
                  <Seals members={each.members} size={36} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Txt style={type(16, 21, 600)}>{each.name}</Txt>
                    <Txt numberOfLines={1} style={type(13.5, 18, 400, C.ink2)}>{each.last}</Txt>
                  </View>
                  {each.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.blue }} /> : null}
                </View>
              </Tap>
            ))}
          </Popover>
        ) : null}
        {menu === 'people' && current ? (
          <Popover side="left" top={top} onClose={() => setMenu(null)}>
            <People
              members={current.members}
              others={room ? room.others : act.candidates(current.key).filter((other) => here?.cards.some((card) => card.thread))}
              earlier={notes}
              grouped={!!room}
              act={act}
              target={current.key}
              onDone={(made) => {
                setMenu(null);
                if (made) onThread(made);
              }}
            />
          </Popover>
        ) : null}
        {menu === 'account' ? (
          <Popover side="right" top={top} onClose={() => setMenu(null)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#F3F6FB', borderBottomWidth: 1, borderColor: C.hair }}>
              <Initial name={letter} />
              <View style={{ flex: 1, gap: 1 }}>
                <Txt numberOfLines={1} style={type(15, 20, 600)}>{page.email ?? ''}</Txt>
                {page.verified ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Seal size={15} />
                    <Txt style={type(13, 17, 600, C.blue)}>Identity verified</Txt>
                  </View>
                ) : null}
              </View>
            </View>
            {page.links.map((link, index) => (
              <Item key={index} first={index === 0} title={link.text} label={link.label ?? link.text} onPress={() => onOpen(link)} />
            ))}
            {mail.switches && rows.length ? (
              <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingTop: 10 }}>
                <Txt accessibilityRole="header" aria-level={2} style={[type(12, 16, 700, C.ink2), { paddingHorizontal: 16, letterSpacing: 0.6 }]}>NOTIFICATIONS</Txt>
                {senders.map((sender) => {
                  const off = mail.switches!.muted[sender.agency] === true;
                  return (
                    <Tap key={sender.agency} accessibilityRole="switch" accessibilityLabel={`Notifications from ${sender.from}`} accessibilityState={{ checked: !off }} scale={1} highlight="rgba(20,33,61,0.07)" onPress={() => act.quiet(sender.agency, !off)}>
                      <View style={{ marginLeft: 16, paddingRight: 14, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Txt style={[type(16, 21, 600), { flex: 1 }]}>{sender.from}</Txt>
                        <Txt style={type(15, 20, 600, off ? C.ink2 : C.blue)}>{off ? 'Off' : 'On'}</Txt>
                      </View>
                    </Tap>
                  );
                })}
                <Txt style={[type(13, 17, 400, C.ink2), { paddingHorizontal: 16, paddingBottom: 10 }]}>Security alerts are always on. A message still arrives here when its notification is off.</Txt>
              </View>
            ) : null}
            {leave ? <Item first={!page.links.length} danger title={leave.submits[0].label} onPress={() => onSend(leave, initial(page), leave.submits[0])} /> : null}
          </Popover>
        ) : null}
      </KeyboardAvoidingView>
    </Hall>
  );
}
