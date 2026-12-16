import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskBox, Heard, Said } from '../components/chat';
import { Tap } from '../components/motion';
import { chevron, Seal, Txt } from '../components/ui';
import { C, type } from '../theme';
import { initial, shown, SIGN_OUT, type Form, type Link, type Page, type Submit, type Turn, type Typed } from './pages';
import { Alert, Denim } from './ui';

type Props = { page: Page; turns: Turn[]; busy: boolean; error: string | null; onSend: (form: Form, typed: Typed, submit?: Submit) => void; onOpen: (link: Link) => void };

function Chip({ link, onPress }: { link: Link; onPress: () => void }) {
  return (
    <Tap accessibilityRole="link" accessibilityLabel={link.label ?? link.text} onPress={onPress} scale={0.98} style={{ minHeight: 46, borderRadius: 14, backgroundColor: '#EDF2FA', borderWidth: 1, borderColor: 'rgba(20,33,61,0.08)', paddingLeft: 14, paddingRight: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Txt style={[type(15.5, 20, 600, C.navy), { flex: 1 }]}>{link.text}</Txt>
      {chevron}
    </Tap>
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

export function Chat({ page, turns, busy, error, onSend, onOpen }: Props) {
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const leave = page.forms.find((form) => form.id === SIGN_OUT) ?? null;
  const ask = page.forms.find((form) => form !== leave && form.fields.filter(shown).length === 1) ?? null;
  const box = ask?.fields.find(shown) ?? null;
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, [turns.length]);
  const say = (text: string) => {
    if (!ask || !box || busy) return;
    const typed = initial(page);
    onSend(ask, { ...typed, values: { ...typed.values, [box.name]: text.slice(0, box.max_length ?? 1000) } }, ask.submits[0]);
  };
  const said = error ?? page.alert;
  const letter = (page.email ?? '?').slice(0, 1).toUpperCase();
  return (
    <Denim>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 16, alignItems: 'flex-end' }}>
          <Tap accessibilityRole="button" accessibilityLabel={`Account menu, ${page.email ?? ''}`} accessibilityState={{ expanded: menu }} hitSlop={8} scale={0.9} onPress={() => setMenu(!menu)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={type(15, 20, 700, '#FFFFFF')}>{letter}</Txt>
          </Tap>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" accessibilityLabel="Conversation" contentContainerStyle={{ paddingTop: 8, paddingBottom: 16 }}>
          {turns.map((turn, at) =>
            turn.from === 'person' ? (
              <Said key={turn.id} text={turn.text} />
            ) : turn.from === 'notice' && !turn.actions.length ? (
              <Txt key={turn.id} accessibilityLiveRegion="polite" style={[type(13.5, 18, 600, '#DCE6F7'), { textAlign: 'center', marginTop: 14, marginHorizontal: 24 }]}>
                {turn.text}
              </Txt>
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
          {said ? (
            <View style={{ marginHorizontal: 16 }}>
              <Alert>{said}</Alert>
            </View>
          ) : null}
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 8 }}>
          {box ? <AskBox label={box.label ?? page.heading} placeholder={box.hint ?? ''} send={ask?.submits[0].label ?? 'Send'} onSend={say} /> : <Txt style={[type(14, 19, 500, '#DCE6F7'), { textAlign: 'center' }]}>You cannot write here yet.</Txt>}
        </View>
        {menu ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
            <Tap accessibilityRole="button" accessibilityLabel="Close menu" scale={1} sound={null} hap={null} onPress={() => setMenu(false)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(3,8,24,0.38)' }} />
            <View accessibilityRole="menu" style={{ position: 'absolute', right: 16, top: Math.max(insets.top, 10) + 56, width: 288, maxWidth: '92%', borderRadius: 20, backgroundColor: '#FFFFFF', overflow: 'hidden', boxShadow: '0 18px 40px rgba(2,8,26,0.45)' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#F3F6FB', borderBottomWidth: 1, borderColor: C.hair }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt style={type(15, 20, 700, '#FFFFFF')}>{letter}</Txt>
                </View>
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
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Denim>
  );
}
