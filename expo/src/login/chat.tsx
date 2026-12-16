import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskBox, Heard, Said, TextLink } from '../components/chat';
import { Tap } from '../components/motion';
import { chevron, Row, Sheet, Txt } from '../components/ui';
import { type } from '../theme';
import { initial, shown, SIGN_OUT, type Form, type Link, type Page, type Submit, type Turn, type Typed } from './pages';
import { Alert, Denim } from './ui';

type Props = { page: Page; turns: Turn[]; busy: boolean; error: string | null; onSend: (form: Form, typed: Typed, submit?: Submit) => void; onOpen: (link: Link) => void };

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
  return (
    <Denim>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 16, alignItems: 'flex-end' }}>
          <Tap accessibilityRole="button" accessibilityLabel={`Account menu, ${page.email ?? ''}`} accessibilityState={{ expanded: menu }} hitSlop={8} scale={0.9} onPress={() => setMenu(!menu)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={type(15, 20, 700, '#FFFFFF')}>{(page.email ?? '?').slice(0, 1).toUpperCase()}</Txt>
          </Tap>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" accessibilityLabel="Conversation" contentContainerStyle={{ paddingTop: 8, paddingBottom: 16 }}>
          {turns.map((turn) =>
            turn.from === 'person' ? (
              <Said key={turn.id} text={turn.text} />
            ) : turn.from === 'notice' && !turn.actions.length ? (
              <Txt key={turn.id} accessibilityLiveRegion="polite" style={[type(13.5, 18, 600, '#DCE6F7'), { textAlign: 'center', marginTop: 14, marginHorizontal: 24 }]}>
                {turn.text}
              </Txt>
            ) : (
              <Heard key={turn.id}>
                <Txt style={type(16, 22, 400)}>{turn.text}</Txt>
                {turn.actions.map((link, index) => (
                  <TextLink key={index} label={link.text} says={link.label} onPress={() => onOpen(link)} />
                ))}
              </Heard>
            ),
          )}
          {said ? (
            <View style={{ marginHorizontal: 16 }}>
              <Alert>{said}</Alert>
            </View>
          ) : null}
        </ScrollView>
        {menu ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: Math.max(insets.top, 10) + 56 }}>
            <Sheet>
              {page.links.map((link, index) => (
                <Row key={index} first={index === 0} minHeight={52} title={link.text} label={link.label ?? link.text} right={chevron} onPress={() => onOpen(link)} />
              ))}
              {leave ? <Row first={!page.links.length} minHeight={52} title={leave.submits[0].label} sound="back" onPress={() => onSend(leave, initial(page), leave.submits[0])} /> : null}
            </Sheet>
          </View>
        ) : null}
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 8 }}>
          {box ? <AskBox label={box.label ?? page.heading} placeholder={box.hint ?? ''} send={ask?.submits[0].label ?? 'Send'} onSend={say} /> : <Txt style={[type(14, 19, 500, '#DCE6F7'), { textAlign: 'center' }]}>You cannot write here yet.</Txt>}
        </View>
      </KeyboardAvoidingView>
    </Denim>
  );
}
