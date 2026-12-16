import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskBox, Heard, Said } from '../components/chat';
import { Tap } from '../components/motion';
import { chevron, Icon, Seal, Txt } from '../components/ui';
import { C, type } from '../theme';
import { initial, shown, SIGN_OUT, type Form, type Link, type Page, type Submit, type Turn, type Typed } from './pages';
import { threadsOf, type Card, type Mail } from './messages';
import { Alert, Denim } from './ui';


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

type Props = {
  page: Page;
  turns: Turn[];
  mail: Mail;
  thread: string | null;
  busy: boolean;
  error: string | null;
  onSend: (form: Form, typed: Typed, submit?: Submit) => void;
  onOpen: (link: Link) => void;
  onReply: (id: string, text: string) => void;
  onThread: (agency: string | null) => void;
  onSeen: (agency: string) => void;
};

export function Chat({ page, turns, mail, thread, busy, error, onSend, onOpen, onReply, onThread, onSeen }: Props) {
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState<'account' | 'threads' | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const threads = threadsOf(mail.cards);
  const here = threads.find((each) => each.agency === thread) ?? null;
  const waiting = threads.filter((each) => each.unread && each !== here);
  const leave = page.forms.find((form) => form.id === SIGN_OUT) ?? null;
  const ask = page.forms.find((form) => form !== leave && form.fields.filter(shown).length === 1) ?? null;
  const box = ask?.fields.find(shown) ?? null;
  const said = error ?? page.alert;
  const letter = (page.email ?? '?').slice(0, 1).toUpperCase();
  const sent = mail.cards.reduce((count, card) => count + card.replies.length, 0);
  const top = Math.max(insets.top, 10) + 56;
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, [turns.length, mail.cards.length, sent, thread]);
  const unread = here?.unread ?? 0;
  useEffect(() => {
    if (thread && unread) onSeen(thread);
  }, [thread, unread, onSeen]);
  const say = (text: string) => {
    if (!ask || !box || busy) return;
    const typed = initial(page);
    onSend(ask, { ...typed, values: { ...typed.values, [box.name]: text.slice(0, box.max_length ?? 1000) } }, ask.submits[0]);
  };
  const go = (agency: string | null) => {
    setMenu(null);
    onThread(agency);
  };
  return (
    <Denim>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 + Math.max(insets.top, 10) }}>
          {threads.length ? (
            <Round label={waiting.length ? `Conversations, ${waiting.length} with new messages` : 'Conversations'} expanded={menu === 'threads'} dot={!!waiting.length} onPress={() => setMenu(menu === 'threads' ? null : 'threads')}>
              <Icon name="chat" size={20} color="#FFFFFF" />
            </Round>
          ) : null}
          <View style={{ flex: 1, alignItems: 'center' }}>{here ? <Txt accessibilityRole="header" aria-level={1} numberOfLines={1} style={type(17, 22, 700, '#FFFFFF')}>{here.from}</Txt> : null}</View>
          <Round label={`Account menu, ${page.email ?? ''}`} expanded={menu === 'account'} onPress={() => setMenu(menu === 'account' ? null : 'account')}>
            <Txt style={type(15, 20, 700, '#FFFFFF')}>{letter}</Txt>
          </Round>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" accessibilityLabel={here ? `Messages with ${here.from}` : 'Conversation'} contentContainerStyle={{ paddingTop: 8, paddingBottom: 16 }}>
          {here ? (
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
                <View key={each.agency}>
                  <Txt style={[type(12.5, 16, 600, '#DCE6F7'), { marginLeft: 30, marginTop: 14, marginBottom: -4 }]}>Update</Txt>
                  <Heard>
                    <Txt accessibilityLiveRegion="polite" style={type(16, 22, 400)}>{`${each.from} sent you a message.`}</Txt>
                    <Chip link={{ text: 'Open it', label: `Open messages from ${each.from}`, href: '' }} onPress={() => go(each.agency)} />
                  </Heard>
                </View>
              ))}
            </>
          )}
          {mail.status === 'down' ? <Txt accessibilityLiveRegion="polite" style={QUIET}>Messages from agencies cannot be reached right now.</Txt> : null}
          {mail.refused ? <Txt accessibilityLiveRegion="polite" style={QUIET}>A message could not be checked, so it is not shown.</Txt> : null}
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
                <Tap key={choice} accessibilityRole="button" accessibilityLabel={`Reply: ${choice}`} sound="send" hap="medium" scale={0.97} onPress={() => onReply(here.open!.id, choice)} style={{ minHeight: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' }}>
                  <Txt style={type(15.5, 20, 600, '#FFFFFF')}>{choice}</Txt>
                </Tap>
              ))}
            </View>
          ) : null}
          {here ? (
            here.open ? (
              <AskBox key={here.agency} label={`Reply to ${here.from}`} placeholder={`Reply to ${here.from}, sealed`} send="Send reply" onSend={(text) => onReply(here.open!.id, text)} />
            ) : null
          ) : box ? (
            <AskBox label={box.label ?? page.heading} placeholder={box.hint ?? ''} send={ask?.submits[0].label ?? 'Send'} onSend={say} />
          ) : (
            <Txt style={[type(14, 19, 500, '#DCE6F7'), { textAlign: 'center' }]}>You cannot write here yet.</Txt>
          )}
        </View>
        {menu === 'threads' ? (
          <Popover side="left" top={top} onClose={() => setMenu(null)}>
            <Tap accessibilityRole="button" accessibilityLabel="Assistant" accessibilityState={{ selected: !here }} scale={1} highlight="rgba(20,33,61,0.07)" onPress={() => go(null)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, paddingVertical: 10, backgroundColor: here ? undefined : '#F3F6FB' }}>
                <View aria-hidden style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#E8EDF5', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="chat" size={20} color={C.navy} />
                </View>
                <Txt style={[type(16, 21, 600), { flex: 1 }]}>Assistant</Txt>
              </View>
            </Tap>
            {threads.map((each) => (
              <Tap key={each.agency} accessibilityRole="button" accessibilityLabel={`${each.from}${each.unread ? ', new message' : ''}. ${each.last}`} accessibilityState={{ selected: each === here }} scale={1} highlight="rgba(20,33,61,0.07)" onPress={() => go(each.agency)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 64, paddingVertical: 10, borderTopWidth: 1, borderColor: C.hair, backgroundColor: each === here ? '#F3F6FB' : undefined }}>
                  <Initial name={each.from} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Txt style={type(16, 21, 600)}>{each.from}</Txt>
                    <Txt numberOfLines={1} style={type(13.5, 18, 400, C.ink2)}>{each.last}</Txt>
                  </View>
                  {each.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.blue }} /> : null}
                </View>
              </Tap>
            ))}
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
            {leave ? <Item first={!page.links.length} danger title={leave.submits[0].label} onPress={() => onSend(leave, initial(page), leave.submits[0])} /> : null}
          </Popover>
        ) : null}
      </KeyboardAvoidingView>
    </Denim>
  );
}
