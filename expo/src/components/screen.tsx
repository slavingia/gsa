// What every screen sits in: content above, the pocket below. On denim the pocket is stitched. In America it is
// paper, and the pocket is only the place the buttons stand. On a tab screen, and on a screen pushed from one, the
// tab bar floats over the bottom of all of it, so the screen leaves room there.
//
// In America only Home opens with words of its own, its flag and its greeting, and it is the sky for the hour from
// edge to edge: its sheets are glass on that sky. Another tab has no title: the bar under it says where the person
// is. A screen pushed from a tab carries its name small, beside the way back.
import { Children, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import type { Sfx } from '../feel';
import { useFrame, useShort } from '../frame';
import { greetingType, headline, look, onPage } from '../look';
import { useFeature, useWallet } from '../store';
import { GREETING, greetingSize, inks, type Hues } from '../sun';
import { C, type } from '../theme';
import { Satellites } from './america/satellites';
import { Sky, skyAt, Veil } from './america/sky';
import { FocusRegion } from './focus';
import { LinearGradient } from './gradient';
import { useGlided } from './handover';
import { NavButton } from './glass';
import { useScrollKeys } from './keys';
import { Rise, useArrival, useShake } from './motion';
import { Scrolled } from './scrolled';
import { FOOT, PileFoot, useFoot } from './stack';
import { tabRoom } from './tab-room';
import { StandingTabBar } from './tabbar';
import { Texture } from './texture';
import { OnSky, Txt } from './ui';

export const DENIM = require('../../assets/tex/denim.jpg');

export { TAB_BAR, tabRoom } from './tab-room';

function Stitch() {
  return (
    <Svg width="100%" height={20} aria-hidden accessibilityElementsHidden>
      <Path d="M0 10.9H2000" stroke="rgba(3,10,30,0.40)" strokeWidth={2} strokeDasharray="6 4.5" strokeLinecap="round" />
      <Path d="M0 10H2000" stroke="#D1AC6A" strokeOpacity={0.7} strokeWidth={1.7} strokeDasharray="6 4.5" strokeLinecap="round" />
    </Svg>
  );
}

function Interior({ children }: { children: ReactNode }) {
  const l = look();
  if (l.paper) return <View style={[styles.interior, { backgroundColor: l.page }]}>{children}</View>;
  return (
    <Texture source={DENIM} style={styles.interior}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.54)']} style={StyleSheet.absoluteFill} />
      {children}
    </Texture>
  );
}

/** Where a screen's buttons stand. Denim stitches it. Paper leaves it plain. */
function Pocket({ bottom, children }: { bottom: number; children: ReactNode }) {
  const l = look();
  if (l.paper) {
    return (
      <View style={{ paddingTop: 21, paddingBottom: bottom, backgroundColor: l.page }}>
        {children}
      </View>
    );
  }
  return (
    <Texture source={DENIM} style={[styles.pocket, { paddingBottom: bottom }]}>
      <LinearGradient colors={['rgba(120,160,240,0.16)', 'rgba(5,12,34,0.20)']} style={StyleSheet.absoluteFill} />
      <Stitch />
      {children}
    </Texture>
  );
}

function Lead({ text, nudge, flow, delay = 160 }: { text: string; nudge: number; flow?: boolean; delay?: number }) {
  const [shakeStyle, shake] = useShake();
  useEffect(() => {
    if (nudge > 0) shake();
  }, [nudge, shake]);
  return (
    <Animated.View style={shakeStyle}>
      <Rise delay={delay} from={6}>
        <Txt accessibilityLiveRegion="polite" style={[onPage(13, 18, 400, 'quiet'), { textAlign: 'center', marginHorizontal: 24 }, flow ? { marginTop: 8 } : { marginVertical: 6 }]}>
          {text}
        </Txt>
      </Rise>
    </Animated.View>
  );
}

type ScreenProps = {
  title: string;
  followup?: boolean;
  /** Left control in the top bar. Tab screens have none. */
  nav?: 'back' | 'close' | 'plus';
  /** Sound for going back, when the default does not fit (a card sliding back into the pocket, say). */
  backSound?: Sfx;
  /** Right control in the top bar. */
  right?: ReactNode;
  /** This screen sits above the tab bar, which carries the bottom safe area for it. */
  tabs?: boolean | string;
  /**
   * Home’s alone: the sky for the hour behind the whole screen, the flag, and a greeting set large in two lines.
   * Everything on the screen is then glass on that sky. Every other tab opens on its content, on the page.
   */
  hero?: { lead: string; name: string; sky: Hues };
  /** Changes when the screen's opening plays again, so that its title and content arrive again with it. */
  replay?: string;
  /** Small line above the pocket. */
  lead?: string;
  after?: ReactNode;
  notice?: ReactNode;
  scrollLabel?: string;
  /** Change this number to shake the lead, when a disabled button is pressed. */
  nudge?: number;
  /** Change this number to scroll to the end of the content, when something has been added there. */
  reveal?: number;
  /** Buttons that sit inside the pocket. */
  actions?: ReactNode;
  /** A row that floats across the bottom, above the tab bar: where a person asks for something. Every tab has one. */
  dock?: ReactNode;
  /** A credential card under the title, or the wallet's own. It brings its own arrival, so it is left out of the stagger. */
  card?: ReactNode;
  /** The wallet's pile of cards. It lies over the screen from the top of the content, and runs on under whatever floats at the bottom. */
  stack?: ReactNode;
  /** As this goes to 1, what stands around the content leaves: a card is on its way to a screen of its own. */
  away?: SharedValue<number>;
  /** Words for a mark at the top, on a screen that has read something real. No mark otherwise. */
  mark?: string;
  overlay?: ReactNode;
  children?: ReactNode;
};

/** Empty space under the last item in a screen's scrolling content. */
const END = 18;

/** How a strip of sky at the top of the content thins out: solid where the bar ends, clear a little way down. */
const LEAVES = [[0, 1], [0.3, 0.9], [1, 0]] as const;

/** A colour written as six digits, let through by an amount. */
const clear = (hex: string, alpha: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;

/**
 * The colour that shades content at an edge it scrolls past. On denim it is the denim's own average under the screen's
 * shading, at a height given as a fraction from top to bottom. On paper it is ink.
 */
function shadeAt(at: number, alpha: number) {
  if (look().paper) return `rgba(13,20,36,${alpha * 0.7})`;
  const shade = 0.42 + 0.12 * Math.max(0, Math.min(1, at));
  const mix = (tile: number, dark: number) => Math.round(tile * (1 - shade) + dark * shade);
  return `rgba(${mix(43, 5)},${mix(65, 12)},${mix(108, 34)},${alpha})`;
}

export function Screen({ title, nav, backSound, right, tabs, hero, replay = '', lead, after, notice, scrollLabel, nudge = 0, reveal = 0, actions, dock, card, stack, away, overlay, mark, followup, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const frame = useFrame();
  const top = Math.max(insets.top, 10);
  const bottom = Math.max(insets.bottom, 14);
  const short = useShort();
  const still = useReducedMotion();
  const l = look();
  const america = useFeature('americaFont');
  const passes = useFeature('satellites');
  const { proof, surface } = useWallet();
  // A screen pushed from a tab keeps the tab bar, as it does on a phone. A flow that closes takes the whole screen.
  const standing = l.paper && nav === 'back' && !!proof && surface === 'wallet';
  const bar = !!tabs || standing;
  // A card taken out of the wallet's pile has the rest of the pile waiting at the foot of its screen.
  const foot = useFoot() && standing && !!card;
  // The tab bar floats over the screen, which leaves it this much room, and a little more for those cards.
  const room = bar ? tabRoom(insets.bottom) + (foot ? FOOT : 0) : 0;
  // On paper, a screen with nothing standing in its pocket runs on under the bar and scrolls clear of it.
  const [docked, setDocked] = useState(0);
  // In a browser the dock's height arrives a frame after the dock is drawn, and for that frame the content showed
  // between its suggestions. So it is measured there before that frame is painted.
  const docks = useRef<ComponentRef<typeof Animated.View>>(null);
  const floats = !!dock;
  useLayoutEffect(() => {
    const node = docks.current;
    if (Platform.OS === 'web' && floats && node instanceof HTMLElement) setDocked(node.offsetHeight);
  }, [floats]);
  const under = bar && l.paper && !actions && !lead ? room + (dock ? docked : 0) : 0;
  // A tab other than Home has no title to show, and a pushed screen keeps its title in the bar at any height.
  const plain = l.paper && !!tabs && !hero;
  const inline = (short && !hero) || standing;
  // A long title on a narrow screen drops a size rather than wrap onto a second line.
  const narrow = !tabs && frame.width < 390;
  // A card that glided here from the wallet is in its place already, so the screen opens around it at once: its bar
  // comes up as the card lands, and what is under the card follows without waiting for it.
  const glided = useGlided() && !!card;
  const opened = useArrival('rise', 0);
  const landing = useAnimatedStyle(() => ({ opacity: glided ? Math.min(1, opened.value * 2.4) : 1 }));
  const scroller = useScrollKeys();
  const y = useSharedValue(0);
  const seen = useSharedValue(0);
  const all = useSharedValue(0);
  // Where the scrolling area starts and ends on the screen, as fractions, so its fades can match the denim there.
  const [span, setSpan] = useState<[number, number]>([0.12, 0.7]);

  // The hint line explains a disabled button. If it has scrolled out of sight, bring it back before it shakes.
  useEffect(() => {
    if (nudge > 0 && short) scroller.current?.scrollToEnd({ animated: !still });
  }, [nudge, short, still, scroller]);
  useEffect(() => {
    if (!reveal) return;
    const id = requestAnimationFrame(() => {
      if (all.value - seen.value > END + under) scroller.current?.scrollToEnd({ animated: !still });
    });
    return () => cancelAnimationFrame(id);
  }, [reveal, all, seen, still, scroller, under]);

  // The small title in the bar: always there on a short screen and a pushed one, otherwise it appears once the large one has scrolled away.
  const small = useAnimatedStyle(() => ({ opacity: inline ? 1 : interpolate(y.value, [26, 44], [0, 1], Extrapolation.CLAMP) }));
  // Content fades out at an edge it continues past, which also says there is more to scroll to.
  const above = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, 14], [0, 1], Extrapolation.CLAMP) }));
  // Home's greeting: two lines, in the ink that reads on the sky behind them. The sky stays where it is while the
  // page moves over it, and every colour of it takes the same ink, so the words read wherever they are.
  const sky = hero && l.paper ? hero.sky : null;
  // The greeting has no bar over it: its first line shares its row with the button at the top right, so it is
  // sized for the longest greeting to end well clear of that button (see greetingSize).
  const line = greetingSize(frame.width, short) + 6;
  // The first thing under the name follows it closely: they are read together.
  const gap = short ? 8 : 4;
  const words = top + GREETING.top;
  const greeting = sky ? inks([skyAt(sky, words / frame.height), skyAt(sky, (words + line) / frame.height)], l.night) : null;
  // Where the scrolling area is on the screen, for the strips of sky that content leaves behind.
  const [from, to] = [span[0] * frame.height, span[1] * frame.height];
  const around = useAnimatedStyle(() => ({ opacity: away ? interpolate(away.value, [0, 0.5], [1, 0], Extrapolation.CLAMP) : 1 }));
  // The empty space under the last item does not count: only fade when something real is cut off.
  const below = useAnimatedStyle(() => ({ opacity: interpolate(all.value - seen.value - y.value - END - under, [0, 14], [0, 1], Extrapolation.CLAMP) }));

  return (
    <FocusRegion title={typeof tabs === 'string' ? tabs : title} tabs={!!tabs}>
      <Interior>
        {sky ? <Sky sky={sky} /> : null}
        {/* The one thing that ever crosses the sky, and only at night. It stays low, just over the line to ask on. */}
        {sky && l.night && passes && !still ? <Satellites width={frame.width} floor={to - under} /> : null}
        {/* The mark sits above everything on the screen, a carried card included. */}
        <View style={{ paddingTop: top, alignItems: 'center', zIndex: 20, pointerEvents: 'none' }}>
          {mark ? (
            <View style={styles.pill}>
              <Txt style={type(11.5, 16, 600, '#FFFFFF')}>{mark}</Txt>
            </View>
          ) : (
            <View style={styles.pillSpace} />
          )}
        </View>
        {overlay}
        <OnSky value={!!sky}>
        {hero ? null : plain ? (
          // No flag and no title: the tab bar says which tab this is. The name is still there for a screen reader.
          <View style={right ? styles.bar : { height: 8 }}>
            <Txt accessibilityRole="header" aria-level={1} style={styles.unseen}>{title}</Txt>
            {right ? <View style={{ flex: 1 }} /> : null}
            {right ? <Animated.View style={around}>{right}</Animated.View> : null}
          </View>
        ) : (
          <Animated.View style={[styles.bar, glided ? landing : null]}>
            {nav ? <NavButton kind={nav} sound={backSound} /> : <View style={styles.barSide} />}
            <Animated.View aria-hidden={!inline} style={[{ flex: 1, alignItems: 'center', paddingHorizontal: 10 }, small]}>
              <Txt numberOfLines={1} accessibilityRole={inline ? 'header' : undefined} aria-level={inline ? 1 : undefined} style={headline(tabs ? 20 : 18, 24, america)}>
                {title}
              </Txt>
            </Animated.View>
            {right ?? <View style={styles.barSide} />}
          </Animated.View>
        )}
        <View
          style={{ flex: 1 }}
          onLayout={(e) => {
            const { y: from, height } = e.nativeEvent.layout;
            if (height > 0) setSpan([from / frame.height, (from + height) / frame.height]);
          }}>
          <ScrollView
            ref={scroller}
            {...(Platform.OS === 'web' && scrollLabel ? { role: 'group' as const, tabIndex: 0 as const, accessibilityLabel: scrollLabel } : {})}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: END + under }}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              y.set(e.nativeEvent.contentOffset.y);
            }}
            onLayout={(e) => {
              seen.set(e.nativeEvent.layout.height);
            }}
            onContentSizeChange={(_, height) => {
              all.set(height);
            }}>
            {hero ? (
              // The greeting, then who it is to: the first line a little softer than the name under it. It is the top
              // of the screen. There is no bar over it, and the button at the top right stands beside its first line.
              // It does not come up with the rest: the opening's own words travel to this place and become these
              // (splash.tsx), so they have to be standing here, still, when the opening clears from over them.
              <View>
                <View style={{ marginHorizontal: GREETING.left, marginTop: GREETING.top - 26, marginBottom: gap }}>
                  <Txt accessibilityRole="header" aria-level={1} style={styles.unseen}>{title}</Txt>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: line }}>
                    <Txt aria-hidden numberOfLines={1} style={[greetingType(line - 6, line), { flex: 1 }, greeting ? { color: greeting.soft } : null]}>{hero.lead}</Txt>
                    {right ? <Animated.View style={around}>{right}</Animated.View> : null}
                  </View>
                  <Txt aria-hidden numberOfLines={1} style={[greetingType(line - 6, line), greeting ? { color: greeting.title } : null]}>{hero.name}</Txt>
                </View>
              </View>
            ) : inline || plain ? null : (
              <Rise visible={followup}>
                <Txt accessibilityRole="header" aria-level={1} style={[narrow ? headline(30, 36, america) : headline(34, 40, america), { marginHorizontal: 20 }]}>
                  {title}
                </Txt>
              </Rise>
            )}
            <Scrolled value={y}>
              {card}
              {Children.toArray(children).map((child, i) => (
                <Rise key={`${replay}/${i}`} visible={followup} index={i + (glided ? 0 : card ? 2 : 1)}>
                  {child}
                </Rise>
              ))}
            </Scrolled>
            {short && lead ? <Lead flow text={lead} nudge={nudge} delay={glided ? 110 : undefined} /> : null}
            {after}
          </ScrollView>
          {away ? null : sky ? (
            // On the sky, content leaves under the bar into the sky itself.
            <Animated.View style={[styles.fade, { top: 0 }, above]}>
              <Veil sky={sky} top={from} height={22} screen={frame.height} solid={LEAVES} />
            </Animated.View>
          ) : (
            <Animated.View style={[styles.fade, { top: 0, height: 8 }, above]}>
              <LinearGradient colors={[shadeAt(span[0], 0.08), shadeAt(span[0], 0.035), shadeAt(span[0], 0)]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
            </Animated.View>
          )}
          {stack ? null : under && dock && sky ? (
            <Veil sky={sky} top={to - under - 34} height={under + 34} screen={frame.height} solid={[[0, 0], [34 / (under + 34), 0.96], [1, 1]]} style={[styles.fade, { bottom: 0 }]} />
          ) : under && dock ? (
            // Content is gone by the time it reaches the line to ask on, so nothing shows between its suggestions.
            <LinearGradient colors={[clear(l.page, 0), clear(l.page, 0.96), l.page]} locations={[0, 34 / (under + 34), 1]} style={[styles.fade, { bottom: 0, height: under + 34 }]} />
          ) : under ? (
            // Content thins out as it passes under the bar, so the bar's own words stay easy to read.
            <LinearGradient colors={[clear(l.page, 0), clear(l.page, 0.6), l.page]} locations={[0, 0.45, 0.88]} style={[styles.fade, { bottom: 0, height: under + 22 }]} />
          ) : (
            <Animated.View style={[styles.fade, { bottom: 0, height: 8 }, below]}>
              <LinearGradient colors={[shadeAt(span[1], 0), shadeAt(span[1], 0.035), shadeAt(span[1], 0.08)]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
            </Animated.View>
          )}
          {stack}
        </View>
        {under ? (
          // Nothing stands under the content, so a notice floats over it like the bar does.
          notice ? <View style={[styles.floating, { left: 0, right: 0, bottom: under - 6 }]}>{notice}</View> : null
        ) : (
          <>
            {notice ?? (!short && lead ? <Lead text={lead} nudge={nudge} delay={glided ? 110 : undefined} /> : null)}
            <Pocket bottom={bar ? room + (dock ? docked + 6 : 0) : bottom + 6}>
              {actions ? (
                <Rise delay={glided ? 140 : 200} from={8} style={{ paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
                  {actions}
                </Rise>
              ) : null}
            </Pocket>
          </>
        )}
        {dock ? (
          <Animated.View ref={docks} onLayout={(e) => setDocked(Math.round(e.nativeEvent.layout.height))} style={[styles.dock, { bottom: room ? room - 6 : bottom + 6 }, around]}>
            {/* Whatever floats at the bottom is glass, like the tab bar under it: the page or the cards behind show through. */}
            <OnSky value={l.paper}>
              {/* It is there from a tab's first frame. The line to ask on stands on every tab, so it does not leave and
                  come back when the tab changes, and on Home the opening screen sets its flag down in it. */}
              {dock}
            </OnSky>
          </Animated.View>
        ) : null}
        </OnSky>
        {foot ? <PileFoot /> : null}
        {standing ? <StandingTabBar /> : null}
      </Interior>
    </FocusRegion>
  );
}

const styles = StyleSheet.create({
  interior: { flex: 1, backgroundColor: C.denim, overflow: 'hidden' },
  pillSpace: { height: 26 },
  pill: { height: 26, paddingHorizontal: 13, borderRadius: 13, backgroundColor: 'rgba(6,11,26,0.78)', justifyContent: 'center' },
  bar: { height: 52, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  barSide: { width: 44, height: 44 },
  fade: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
  floating: { position: 'absolute', right: 20, zIndex: 3 },
  unseen: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  dock: { position: 'absolute', left: 0, right: 0, zIndex: 3 },
  pocket: { backgroundColor: C.pocket, borderTopWidth: 1, borderColor: 'rgba(190,212,255,0.26)' },
});
