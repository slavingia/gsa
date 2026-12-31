import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openApp } from '../../src/apps/phone';
import { answer, suggestions, type Answer, type Step } from '../../src/ask/answers';
import { NOTE_LOCAL, NOTE_USAI, proxyUrl, USAI_LABEL, withUsai } from '../../src/ask/usai';
import { useKnown } from '../../src/ask/known';
import { AskWords } from '../../src/components/ask-dock';
import { Waiting } from '../../src/components/controls';
import { FocusRegion } from '../../src/components/focus';
import { NavButton } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Rise, Tap } from '../../src/components/motion';
import { chevron, Icon, IconTile, Row, Sheet, Txt } from '../../src/components/ui';
import { feel, timeline } from '../../src/feel';
import { useShort } from '../../src/frame';
import { headline, look, title } from '../../src/look';
import { askIrsForRefund, beginErrand, keepChat, useFeature, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';

type Turn = { id: number; asked: string; said: Answer | null };

/** One thing to ask, as a pill. */
function Suggestion({ words, onPress }: { words: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={words} onPress={onPress} sound="select" hap="select">
      <View style={{ minHeight: 38, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 19, justifyContent: 'center', backgroundColor: look().sheet, borderWidth: 1, borderColor: look().line }}>
        <Txt style={type(14.5, 19, 600, C.blue)}>{words}</Txt>
      </View>
    </Tap>
  );
}

/**
 * Ask for something in your own words. The words are matched on this phone against a short list (src/ask/answers.ts),
 * and each answer is a line and the screens that do the thing. A conversation is kept on this phone as one of Home's
 * chats (Sahil, 2026-12-28), for this visit, so it can be opened again. It is never put in Activity, and never sent,
 * with one exception: with `askUsai` on and a proxy configured, a question the list cannot answer is sent alone to
 * USAi, GSA's AI platform (src/ask/usai.ts; Sahil, 2026-12-30: “ensure we're using usai.gov all this”), and its reply
 * is shown labelled as USAi's. A chat opened again is answered from the list alone and sends nothing.
 */
export default function Ask() {
  const { q, chat } = useLocalSearchParams<{ q?: string; chat?: string }>();
  const known = useKnown();
  // Opened from Home's list, it is that conversation again, with each answer as it stands now.
  const [past] = useState(useWallet().chats.find((kept) => kept.id === chat));
  const [id] = useState(() => past?.id ?? `chat-${Date.now().toString(36)}`);
  const insets = useSafeAreaInsets();
  const short = useShort();
  const still = useReducedMotion();
  const america = useFeature('americaFont');
  // On only with the flag and a proxy to send to. Off, nothing a person types leaves the phone.
  const usai = useFeature('askUsai') && !!proxyUrl();
  const l = look();
  const [turns, setTurns] = useState<Turn[]>(() => (past?.asked ?? []).map((asked, i) => ({ id: i + 1, asked, said: answer(asked, known) })));
  const [text, setText] = useState('');
  const [box, setBox] = useState(0);
  const [focused, setFocused] = useState(false);
  const count = useRef(turns.length);
  const first = useRef(q);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const ask = useCallback((words: string) => {
    const asked = words.trim().slice(0, 200);
    if (!asked) return;
    count.current += 1;
    setTurns((all) => [...all, { id: count.current, asked, said: null }]);
    keepChat(id, asked);
    setText('');
    // The box owns its text, so clearing it means starting it afresh.
    setBox((n) => n + 1);
  }, [id]);

  // Opened from one of Home’s suggestions, so that is already asked.
  useEffect(() => {
    if (first.current) ask(first.current);
    first.current = undefined;
  }, [ask]);

  // The answer comes a moment after the question, so it reads as an answer and not as the page changing.
  const waiting = turns.find((turn) => !turn.said);
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    const settle = (said: Answer) => {
      if (!live) return;
      setTurns((all) => all.map((turn) => (turn.id === waiting.id ? { ...turn, said } : turn)));
      feel('tick', 'light');
    };
    const stop = timeline([[still ? 0 : 560, () => {
      // The list answers first. Only a question it cannot answer goes to USAi, and any failure leaves the list's own line.
      const local = answer(waiting.asked, known);
      if (usai && local.topic === null) withUsai(waiting.asked, local, true).then(settle);
      else settle(local);
    }]]);
    return () => {
      live = false;
      stop();
    };
  }, [waiting, known, still, usai]);

  // What is known about a refund can change while the chat is open: the IRS app answers. So that one
  // answer is always worked out from what is known now, and the IRS app's reply shows up in the turn that asked.
  const shown = turns.map((turn) => (turn.said?.topic === 'refund' ? { ...turn, said: answer(turn.asked, known) } : turn));
  const heard = useRef(known.irsSaid);
  useEffect(() => {
    if (heard.current === known.irsSaid) return;
    heard.current = known.irsSaid;
    feel('tick', 'light');
  }, [known.irsSaid]);

  const go = (step: Step) => {
    // A question for the IRS app: the phone switches to it, and its answer comes back to this conversation.
    if (step.asks) askIrsForRefund();
    else if (step.need) {
      beginErrand(step.need, true);
      router.push('/checklist');
    } else if (step.app) openApp(step.app, 'sign-in');
    else if (step.tab) {
      router.dismissAll();
      router.navigate(`/${step.tab}`);
    } else if (step.href) router.push(step.href);
  };

  const asked = new Set(turns.map((turn) => turn.said?.topic));
  const more = suggestions(known).filter((s) => !asked.has(s.topic));
  const last = turns[turns.length - 1];
  const top = Math.max(insets.top, 10);
  const ready = text.trim().length > 0;
  return (
    <FocusRegion title="Ask">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: l.page }}>
        <View style={{ paddingTop: top + 26, paddingHorizontal: 20, height: top + 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <NavButton kind="close" />
          <Txt accessibilityRole={turns.length ? 'header' : undefined} aria-level={turns.length ? 1 : undefined} aria-hidden={!turns.length} style={[headline(18, 24, america), { opacity: turns.length ? 1 : 0 }]}>Ask</Txt>
          <View style={{ width: 44 }} />
        </View>
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: !still })}>
          {turns.length === 0 ? (
            <View style={{ flex: 1, justifyContent: 'center', paddingBottom: short ? 0 : 30, gap: short ? 14 : 22 }}>
              <View style={{ gap: 8 }}>
                <Txt accessibilityRole="header" aria-level={1} style={[title(short ? 30 : 36, short ? 36 : 43, america, l.title), { textAlign: 'center' }]}>What do you need?</Txt>
                <Txt style={[type(16.5, 23, 400, l.text), { textAlign: 'center' }]}>Ask in your own words, or pick one.</Txt>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                {more.map((s) => <Suggestion key={s.topic} words={s.ask} onPress={() => ask(s.ask)} />)}
              </View>
            </View>
          ) : (
            <View accessibilityLiveRegion="polite" style={{ gap: 22 }}>
              {shown.map((turn) => (
                <View key={turn.id} style={{ gap: 14 }}>
                  <View accessible accessibilityLabel={`You asked: ${turn.asked}`} style={{ alignSelf: 'flex-end', maxWidth: '84%', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderBottomRightRadius: 7, backgroundColor: C.seal }}>
                    <Txt style={type(16.5, 23, 400, '#FFFFFF')}>{turn.asked}</Txt>
                  </View>
                  {turn.said ? (
                    <Rise key={turn.said.text} from={8}>
                      <View style={{ gap: 12 }}>
                        {turn.said.from ? (
                          // Who the answer came from, when another agency's app gave it.
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Mark name={turn.said.from.mark} size={22} />
                            <Txt style={type(13.5, 18, 600, l.quiet)}>{turn.said.from.text}</Txt>
                          </View>
                        ) : null}
                        <Txt style={type(17, 25, 400, l.title)}>{turn.said.text}</Txt>
                        {turn.said.via === 'usai' ? <Txt style={type(13.5, 18, 500, l.quiet)}>{USAI_LABEL}</Txt> : null}
                        <View style={{ marginHorizontal: -20 }}>
                          <Sheet>
                            {turn.said.steps.map((step, i) => (
                              <Row key={step.title} first={i === 0} minHeight={64} left={step.mark ? <Mark name={step.mark} /> : <IconTile name={step.icon ?? 'next'} />} title={step.title} sub={step.sub} right={chevron} onPress={() => go(step)} />
                            ))}
                          </Sheet>
                        </View>
                      </View>
                    </Rise>
                  ) : (
                    <View accessible accessibilityRole="image" accessibilityLabel="Looking" style={{ height: 25, justifyContent: 'center', alignSelf: 'flex-start' }}>
                      <Waiting color={C.blue} />
                    </View>
                  )}
                </View>
              ))}
              {last?.said && more.length ? (
                // What to ask next comes up after the answer it follows, not before it.
                <Rise key={last.id} index={2} from={8}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {more.slice(0, 3).map((s) => <Suggestion key={s.topic} words={s.ask} onPress={() => ask(s.ask)} />)}
                  </View>
                </Rise>
              ) : null}
            </View>
          )}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 14) + 4, gap: 8 }}>
          <View style={{ minHeight: 52, borderRadius: 26, paddingLeft: 20, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: l.sheet, borderWidth: focused ? 1.5 : 1, borderColor: focused ? C.blue : l.line, boxShadow: l.lift }}>
            {/* The line reads as it does on every tab, flag and all, until something is typed on it. */}
            {text ? null : <View style={{ position: 'absolute', left: 20, right: 56, top: 0, bottom: 0, flexDirection: 'row', pointerEvents: 'none' }}><AskWords color={l.quiet} /></View>}
            <TextInput
              key={box}
              accessibilityLabel="Ask America anything"
              autoFocus={!q}
              onChangeText={setText}
              onSubmitEditing={() => ask(text)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              submitBehavior="submit"
              returnKeyType="send"
              enterKeyHint="send"
              maxLength={200}
              autoComplete="off"
              textContentType="none"
              importantForAutofill="no"
              style={[type(16.5, 22, 400, l.title), { flex: 1, paddingVertical: 12 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
            />
            <Tap accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !ready }} disabled={!ready} onPress={() => ask(text)} scale={0.9} hap="medium">
              <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? l.fill : l.wash }}>
                <Icon name="up" size={18} sw={2.4} color={ready ? l.onFill : l.quiet} />
              </View>
            </Tap>
          </View>
          <Txt style={[type(12.5, 17, 400, l.quiet), { textAlign: 'center' }]}>{usai ? NOTE_USAI : NOTE_LOCAL}</Txt>
        </View>
      </KeyboardAvoidingView>
    </FocusRegion>
  );
}
