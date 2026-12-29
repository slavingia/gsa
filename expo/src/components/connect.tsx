import { useEffect, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { SPRING } from '../feel';
import { type } from '../theme';
import { AmericaTile } from './america/mark';
import { IRS_BLUE, IRS_SEAL, PrintedMark } from './marks';
import { Icon, type IconName } from './ui';

/**
 * Whose icon stands at one end of a connection. An app is drawn as its icon on the phone's home screen. The rest
 * have no icon of their own here and are drawn as a plain tile: an ID in the phone's wallet, a state's digital
 * identity, an agency with no app in this prototype. Something that is only a sample (a tax preparer's app, a car
 * rental's) or an office with no mark here describes its own plain tile: one drawing, or its few letters.
 */
export type End = 'america' | 'irs' | 'va' | 'ssa' | 'utah' | 'medicare' | 'medicaid' | 'accounts' | 'utahId' | 'walletId' | { icon: IconName } | { letters: string };

const VA_BLUE = '#003E73';
const SLATE = '#1B2238';

/** A plain tile with one drawing on it, for something that has no icon of its own. */
function Plain({ size, icon, fill = SLATE }: { size: number; icon: IconName; fill?: string }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: fill }}>
      <Icon name={icon} size={size * 0.5} sw={1.7} color="#FFFFFF" />
    </View>
  );
}

function Letters({ size, fill, children }: { size: number; fill: string; children: string }) {
  const set = size * (children.length > 3 ? 0.25 : children.length > 2 ? 0.32 : 0.42);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: fill }}>
      <Text style={[type(set, set * 1.2, 800, '#FFFFFF'), { letterSpacing: size * 0.012 }]}>{children}</Text>
    </View>
  );
}

function face(end: End, size: number) {
  if (typeof end === 'object') return 'icon' in end ? <Plain size={size} icon={end.icon} /> : <Letters size={size} fill={SLATE}>{end.letters}</Letters>;
  switch (end) {
    case 'america': return <AmericaTile size={size} />;
    case 'irs': return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: IRS_BLUE }}>
        <PrintedMark name="irsSeal" width={size * IRS_SEAL} height={size * IRS_SEAL} />
      </View>
    );
    // The two letters in white on the blue of the VA's own icon. They are ours, not the VA's lettering.
    case 'va': return <Letters size={size} fill={VA_BLUE}>VA</Letters>;
    // Social Security has no app in this prototype, so it is its letters on the blue of its stand-in's pages.
    case 'ssa': return <Letters size={size} fill="#0B4778">SSA</Letters>;
    case 'utah': return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
        <PrintedMark name="dws" width={size * 0.8} />
      </View>
    );
    // Medicare has no mark in this prototype, so it is a plain tile on the blue of its stand-in's page.
    case 'medicare': return <Plain size={size} icon="health" fill="#0071BC" />;
    case 'medicaid': return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
        <PrintedMark name="medicaid" width={size * 0.82} />
      </View>
    );
    case 'accounts': return <PrintedMark name="accountsIcon" width={size} />;
    // Utah has chosen no mark for its digital identity, so it is the two letters and nothing else.
    case 'utahId': return <Letters size={size} fill="#181B3F">UT</Letters>;
    case 'walletId': return <Plain size={size} icon="id" />;
  }
}

/** One end of a connection: an icon the size and shape of an app's on the home screen, with a soft shadow under it. */
export function AppIcon({ end, size = 72, dark }: { end: End; size?: number; /** The ground is dark, so the shadow is black and a fine light edge stands in for it. */ dark?: boolean }) {
  // A white tile needs an edge on a pale ground, and every tile needs one on a dark ground.
  const pale = end === 'utah' || end === 'medicaid' || end === 'accounts';
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.225, boxShadow: dark ? '0px 10px 26px rgba(0,0,0,0.42)' : '0px 1px 3px rgba(13,20,36,0.10), 0px 10px 24px rgba(13,20,36,0.14)' }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.225, overflow: 'hidden' }}>{face(end, size)}</View>
      {dark || pale ? <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size * 0.225, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.16)' : 'rgba(13,20,36,0.10)', pointerEvents: 'none' }} /> : null}
    </View>
  );
}

const DOTS = [0, 1, 2];
/** When each part arrives, in milliseconds: the one that asks, the dots across, the one that is asked. */
const ARRIVES = { from: 60, dot: 240, step: 90, to: 500 };

function Arriving({ delay, pop, children }: { delay: number; pop?: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) t.set(withDelay(delay, pop ? withSpring(1, SPRING.pop) : withTiming(1, { duration: 160 })));
  }, [t, delay, pop, still]);
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, t.value * 2)), transform: [{ scale: pop ? 0.82 + 0.18 * t.value : 1 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * Two apps and the dots between them: who is asking, then who is asked (Sahil, 2026-12-29: “I like icons with … to
 * indicate connection. More modern than the seals and logos. Also big and center?”, and “I meant the oauth
 * consenty screens for that”). It stands big and in the middle at the top of a page where one app asks another for
 * something, in place of a seal or a logo in a masthead. The asker is on the left wherever it is used.
 *
 * It arrives once, left to right, and then stays still. With Reduce Motion it is simply there. `label` says in
 * words what the picture says, for a screen reader.
 */
export function Connection({ from, to, label, size = 72, dark, delay = 0 }: { from: End; to: End; label: string; size?: number; dark?: boolean; /** Milliseconds to wait before it arrives, where something is still clearing off the page. */ delay?: number }) {
  const dot = Math.max(5, Math.round(size * 0.095));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Math.round(size * 0.24) }}>
      <Arriving delay={delay + ARRIVES.from} pop><AppIcon end={from} size={size} dark={dark} /></Arriving>
      <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: dot }}>
        {DOTS.map((i) => (
          <Arriving key={i} delay={delay + ARRIVES.dot + i * ARRIVES.step}>
            <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: dark ? 'rgba(255,255,255,0.5)' : 'rgba(13,20,36,0.32)' }} />
          </Arriving>
        ))}
      </View>
      <Arriving delay={delay + ARRIVES.to} pop><AppIcon end={to} size={size} dark={dark} /></Arriving>
    </View>
  );
}
