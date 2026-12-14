// The denim wallet interior every screen sits in: content above, the stitched pocket below.
import { LinearGradient } from 'expo-linear-gradient';
import { Children, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { stackColors } from '../data';
import { feel, SPRING, type Sfx } from '../feel';
import { useFrame, useShort } from '../frame';
import { clearToast, useWallet, type Toast } from '../store';
import { C, onDenim, type } from '../theme';
import { NavButton } from './glass';
import { Rise, Tap, useShake } from './motion';
import { Texture } from './texture';
import { Txt } from './ui';

export const DENIM = require('../../assets/tex/denim.jpg');
export const STEEL = require('../../assets/tex/steel.jpg');

function Stitch() {
  return (
    <Svg width="100%" height={20} accessibilityElementsHidden>
      <Path d="M0 10.9H2000" stroke="rgba(3,10,30,0.40)" strokeWidth={2} strokeDasharray="6 4.5" strokeLinecap="round" />
      <Path d="M0 10H2000" stroke="#D1AC6A" strokeOpacity={0.7} strokeWidth={1.7} strokeDasharray="6 4.5" strokeLinecap="round" />
    </Svg>
  );
}

function Edge({ color, i }: { color: string; i: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(120 + i * 45, withSpring(1, SPRING.card)));
  }, [t, i]);
  const settle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - t.value) * 16 }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: i * 6, height: 40, backgroundColor: color, borderTopLeftRadius: 14, borderTopRightRadius: 14, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }, settle]} />;
}

/** The top edges of the person's cards, peeking above the pocket. They settle as each screen opens. */
function CardEdges() {
  const colors = stackColors(useWallet().order);
  return (
    <View style={{ height: colors.length * 6 + 8, marginHorizontal: 20, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {colors.map((c, i) => (
        <Edge key={`${c}-${i}`} color={c} i={i} />
      ))}
    </View>
  );
}

/**
 * The small hint line. It sits above the pocket, or at the end of the content on a short screen (`flow`).
 * It shakes when a disabled button is pressed, and steps aside while a toast is up.
 */
function Lead({ text, nudge, flow }: { text: string; nudge: number; flow?: boolean }) {
  const { toast } = useWallet();
  const [shakeStyle, shake] = useShake();
  const show = useSharedValue(1);
  useEffect(() => {
    if (nudge > 0) shake();
  }, [nudge, shake]);
  useEffect(() => {
    show.set(withTiming(toast ? 0 : 1, { duration: toast ? 120 : 240 }));
  }, [toast, show]);
  const fade = useAnimatedStyle(() => ({ opacity: show.value }));
  return (
    <Animated.View style={[shakeStyle, fade]}>
      <Rise delay={160} from={6}>
        <Txt accessibilityLiveRegion="polite" style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center', marginHorizontal: 36 }, flow ? { marginTop: 20 } : { marginBottom: 12 }]}>
          {text}
        </Txt>
      </Rise>
    </Animated.View>
  );
}

type ScreenProps = {
  title: string;
  /** Left control in the top bar. Tab screens have none. */
  nav?: 'back' | 'close';
  /** Sound for going back, when the default does not fit (a card sliding back into the pocket, say). */
  backSound?: Sfx;
  /** Right control in the top bar. */
  right?: ReactNode;
  /** This screen sits above the tab bar, which carries the bottom safe area for it. */
  tabs?: boolean;
  /** Small line above the pocket. */
  lead?: string;
  /** Change this number to shake the lead, when a disabled button is pressed. */
  nudge?: number;
  /** Change this number to scroll to the end of the content, when something has been added there. */
  reveal?: number;
  /** Buttons that sit inside the denim pocket. */
  actions?: ReactNode;
  /** Replaces the card edges above the pocket. The wallet puts its cards here. */
  stack?: ReactNode;
  /** A credential card shown under the title. It brings its own arrival, so it is left out of the stagger. */
  card?: ReactNode;
  /** Replaces the words in the mark at the top, on the one screen that can read something real. */
  mark?: string;
  children?: ReactNode;
};

/** Empty space under the last item in a screen's scrolling content. */
const END = 18;

/** The denim's average colour under the screen's shading, at a height given as a fraction from top to bottom. */
function denimAt(at: number, alpha: number) {
  const shade = 0.42 + 0.12 * Math.max(0, Math.min(1, at));
  const mix = (tile: number, dark: number) => Math.round(tile * (1 - shade) + dark * shade);
  return `rgba(${mix(43, 5)},${mix(65, 12)},${mix(108, 34)},${alpha})`;
}

export function Screen({ title, nav, backSound, right, tabs, lead, nudge = 0, reveal = 0, actions, stack, card, mark = 'Concept, sample data', children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const frame = useFrame();
  const top = Math.max(insets.top, 10);
  const bottom = Math.max(insets.bottom, 14);
  // On a short screen an inner screen puts its title in the top bar and lets the hint line scroll with the content.
  const short = useShort() && !tabs;
  // A long title on a narrow screen drops a size rather than wrap onto a second line.
  const narrow = !tabs && frame.width < 390;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const y = useSharedValue(0);
  const seen = useSharedValue(0);
  const all = useSharedValue(0);
  // Where the scrolling area starts and ends on the screen, as fractions, so its fades can match the denim there.
  const [span, setSpan] = useState<[number, number]>([0.12, 0.7]);

  // The hint line explains a disabled button. If it has scrolled out of sight, bring it back before it shakes.
  useEffect(() => {
    if (nudge > 0 && short) scroller.current?.scrollToEnd({ animated: true });
  }, [nudge, short]);
  useEffect(() => {
    if (reveal > 0) scroller.current?.scrollToEnd({ animated: true });
  }, [reveal]);

  // The small title in the bar: always there on a short screen, otherwise it appears once the large one has scrolled away.
  const small = useAnimatedStyle(() => ({ opacity: short ? 1 : interpolate(y.value, [26, 44], [0, 1], Extrapolation.CLAMP) }));
  // Content fades out at an edge it continues past, which also says there is more to scroll to.
  const above = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, 14], [0, 1], Extrapolation.CLAMP) }));
  // The empty space under the last item does not count: only fade when something real is cut off.
  const below = useAnimatedStyle(() => ({ opacity: interpolate(all.value - seen.value - y.value - END, [0, 14], [0, 1], Extrapolation.CLAMP) }));

  return (
    <Texture source={DENIM} style={styles.interior}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.54)']} style={StyleSheet.absoluteFill} />
      {/* The mark sits above everything on the screen, a carried card included. */}
      <View style={{ paddingTop: top, alignItems: 'center', zIndex: 20, pointerEvents: 'none' }}>
        <View style={styles.pill}>
          <Txt style={type(11.5, 16, 600, '#FFFFFF')}>{mark}</Txt>
        </View>
      </View>
      <View style={styles.bar}>
        {nav ? <NavButton kind={nav} sound={backSound} /> : <View style={styles.barSide} />}
        <Animated.View aria-hidden={!short} style={[{ flex: 1, alignItems: 'center', paddingHorizontal: 10 }, small]}>
          <Txt numberOfLines={1} accessibilityRole={short ? 'header' : undefined} style={[type(17, 22, 700, '#FFFFFF'), onDenim, { letterSpacing: -0.2 }]}>
            {title}
          </Txt>
        </Animated.View>
        {right ?? <View style={styles.barSide} />}
      </View>
      <View
        style={{ flex: 1 }}
        onLayout={(e) => {
          const { y: from, height } = e.nativeEvent.layout;
          if (height > 0) setSpan([from / frame.height, (from + height) / frame.height]);
        }}>
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: END }}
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
          {short ? null : (
            <Rise>
              <Txt accessibilityRole="header" style={[narrow ? type(30, 36, 800, '#FFFFFF') : type(34, 40, 800, '#FFFFFF'), onDenim, { letterSpacing: -0.8, marginHorizontal: 20 }]}>
                {title}
              </Txt>
            </Rise>
          )}
          {card}
          {Children.toArray(children).map((child, i) => (
            <Rise key={i} index={i + (card ? 2 : 1)}>
              {child}
            </Rise>
          ))}
          {short && lead ? <Lead flow text={lead} nudge={nudge} /> : null}
        </ScrollView>
        <Animated.View style={[styles.fade, { top: 0, height: 20 }, above]}>
          <LinearGradient colors={[denimAt(span[0], 0.92), denimAt(span[0], 0.3), denimAt(span[0], 0)]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[styles.fade, { bottom: 0, height: 28 }, below]}>
          <LinearGradient colors={[denimAt(span[1], 0), denimAt(span[1], 0.3), denimAt(span[1], 0.92)]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      {!short && lead ? <Lead text={lead} nudge={nudge} /> : null}
      {stack ?? <CardEdges />}
      <Texture source={DENIM} style={[styles.pocket, { marginTop: stack ? 0 : -10, paddingBottom: tabs ? 12 : bottom + 6 }]}>
        <LinearGradient colors={['rgba(120,160,240,0.16)', 'rgba(5,12,34,0.20)']} style={StyleSheet.absoluteFill} />
        <Stitch />
        {actions ? (
          <Rise delay={200} from={8} style={{ paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
            {actions}
          </Rise>
        ) : null}
      </Texture>
    </Texture>
  );
}

/** A short message that slides up over the pocket, with an optional way back. */
export function ToastHost() {
  const { toast } = useWallet();
  const insets = useSafeAreaInsets();
  // The message being drawn. It outlives the toast itself by a moment, so it can slide away.
  const [shown, setShown] = useState<Toast | null>(null);
  if (toast && toast !== shown) setShown(toast);
  const t = useSharedValue(0);
  useEffect(() => {
    if (toast) {
      t.set(withSpring(1, SPRING.card));
      const timer = setTimeout(() => clearToast(toast.id), 4500);
      return () => clearTimeout(timer);
    }
    t.set(withTiming(0, { duration: 180 }));
    const timer = setTimeout(() => setShown(null), 200);
    return () => clearTimeout(timer);
  }, [toast, t]);
  const slide = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, t.value * 1.5)), transform: [{ translateY: (1 - t.value) * 40 }] }));
  if (!shown) return null;
  return (
    <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { bottom: Math.max(insets.bottom, 14) + 152 }, slide]}>
      <Txt style={[type(15, 20, 500, '#FFFFFF'), { flex: 1 }]}>{shown.text}</Txt>
      {shown.action ? (
        <Tap
          accessibilityRole="button"
          accessibilityLabel={shown.action.label}
          hitSlop={12}
          sound="select"
          onPress={() => {
            shown.action?.run();
            feel(null, 'success');
          }}>
          <Txt style={type(15, 20, 700, '#9CC7FF')}>{shown.action.label}</Txt>
        </Tap>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  interior: { flex: 1, backgroundColor: C.denim, overflow: 'hidden' },
  pill: { height: 26, paddingHorizontal: 13, borderRadius: 13, backgroundColor: 'rgba(6,11,26,0.78)', justifyContent: 'center' },
  bar: { height: 52, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  barSide: { width: 44, height: 44 },
  fade: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
  pocket: { backgroundColor: C.pocket, borderTopWidth: 1, borderColor: 'rgba(190,212,255,0.26)' },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#0B1328',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    shadowColor: '#030A1E',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
});
