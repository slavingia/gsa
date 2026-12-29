// Where a person asks for something: a few things to ask, the ones that matter now first, and the line that opens
// the conversation. It floats above the tab bar on every tab, so asking is always one tap away.
//
// The line reads "Ask", the flag, "anything": the flag is the app's name there, and the only place a signed-in
// screen carries it (Sahil, 2026-12-28). The opening screen sets its flag down on this one, so `askFlag` says
// exactly where it is.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { suggestions } from '../ask/answers';
import { useKnown } from '../ask/known';
import { look } from '../look';
import { C, type } from '../theme';
import { Flag } from './america/mark';
import { Tap } from './motion';
import { tabRoom } from './tab-room';
import { Icon, Txt, useSurface } from './ui';

/** The line to ask on: how tall it is, how far in its words start, and the flag between them. */
export const ASK = { height: 52, inset: 20, gap: 7, flag: 23, size: 16.5, line: 22 } as const;

/**
 * The middle of the flag in the line to ask on, on a screen with the tab bar: from the left and from the top of the
 * screen. `word` is how wide "Ask" is drawn, which only the phone knows.
 */
export function askFlag(screen: number, inset: number, word: number) {
  return { x: 20 + ASK.inset + word + ASK.gap + ASK.flag / 2, y: screen - (tabRoom(inset) - 6) - ASK.height / 2 };
}

/** "Ask", the flag, "anything": the words of the line, here and where the conversation has it. */
export function AskWords({ color }: { color: string }) {
  return (
    <View aria-hidden style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: ASK.gap }}>
      <Txt style={type(ASK.size, ASK.line, 400, color)}>Ask</Txt>
      <Flag width={ASK.flag} light={look().night} />
      <Txt numberOfLines={1} style={[type(ASK.size, ASK.line, 400, color), { flexShrink: 1 }]}>anything</Txt>
    </View>
  );
}

type Props = {
  /** The things to ask, above the line. The wallet leaves them out so its cards keep their room. */
  chips?: boolean;
  /** One round button beside the line: the wallet’s +. */
  trailing?: ReactNode;
};

export function AskDock({ chips = true, trailing }: Props) {
  const known = useKnown();
  const l = look();
  // On Home these are glass on the sky. On another tab they are the page's own sheets.
  const surface = useSurface();
  const ask = (q?: string) => router.push(q ? { pathname: '/ask', params: { q } } : '/ask');
  return (
    <View style={{ gap: 10 }}>
      {chips ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.pills} contentContainerStyle={styles.pillRow}>
          {suggestions(known).map(({ topic, ask: words }) => (
            <Tap key={topic} accessibilityRole="button" accessibilityLabel={words} onPress={() => ask(words)} sound="select" hap="select">
              <View style={[{ height: 38, paddingHorizontal: 15, borderRadius: 19, justifyContent: 'center' }, surface]}>
                <Txt style={type(14.5, 19, 600, C.blue)}>{words}</Txt>
              </View>
            </Tap>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 }}>
        <Tap accessibilityRole="button" accessibilityLabel="Ask America anything" onPress={() => ask()} scale={0.985} style={{ flex: 1 }}>
          <View style={[{ height: ASK.height, borderRadius: ASK.height / 2, paddingLeft: ASK.inset, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }, surface]}>
            <AskWords color={l.text} />
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: l.wash }}>
              <Icon name="up" size={18} sw={2.4} color={l.quiet} />
            </View>
          </View>
        </Tap>
        {trailing}
      </View>
    </View>
  );
}

// A row that scrolls cuts off whatever is drawn outside it, and the pills' shadow (LIFT) reaches 11 points above them
// and 21 below. So the row is that much taller inside, and the same margin taken back keeps everything where it was.
const styles = StyleSheet.create({
  pills: { flexGrow: 0, marginTop: -11, marginBottom: -21 },
  pillRow: { paddingHorizontal: 20, paddingTop: 11, paddingBottom: 21, gap: 8 },
});
