// A rocket going up at dusk, a long way off over the line to ask on (Sahil, 2026-12-29: “Add starship launch at
// dusk”). A small light and what it leaves behind it: a thin warm trail low down, and higher, where the sun still
// reaches, a pale fan that thins out. It passes behind everything on the screen, only on Home, only with the
// `launch` flag on, and never with Reduce Motion. Its way up, its timing and how its trail ages are in
// src/launch.ts. It is nobody's rocket: no name and no mark goes on it or beside it.
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AGAIN, FIRST, HEAD, piece, PIECES, rocket, SHOW, wake } from '../../launch';
import { mix } from '../../sun';

// When the next one may go, on the clock. It is kept outside the screen so that coming back to Home does not send
// one up every time: a launch is something a person happens to catch.
let next = 0;

/** The engine's gold, low in the earth's shadow, and the white the sun gives the exhaust higher up. */
const WARM = '#FFD3A8';
const COOL = '#D9E9FF';

// A piece of the trail is a line a point thick with a soft edge all round it. The edge is what joins one piece to
// the next: the pieces lie end to end at slightly different angles, and hard ends would show as nicks in the trail.
const SOFT = 2;
const BLUR = 4;
const BAND = 1 + 2 * SOFT;

const PIECE = Array.from({ length: PIECES }, (_, i) => i);

/** One piece of the trail. It lies where the light passed. The light draws it in, and then it spreads and fades. */
function Piece({ i, t, width, floor }: { i: number; t: SharedValue<number>; width: number; floor: number }) {
  const lie = useMemo(() => piece(i, width, floor), [i, width, floor]);
  const tint = mix(WARM, COOL, lie.lit);
  const long = lie.long;
  const style = useAnimatedStyle(() => {
    const now = wake(i, t.value);
    // It grows from where the light came into it, so the trail is never ahead of the light.
    return { opacity: now.clear, transform: [{ translateX: (-long * (1 - now.drawn)) / 2 }, { scaleX: Math.max(now.drawn, 0.001) }, { scaleY: now.wide / BAND }] };
  });
  return (
    <View style={{ position: 'absolute', left: lie.x, top: lie.y, width: 0, height: 0, transform: [{ rotate: `${lie.turn}rad` }] }}>
      <Animated.View style={[{ position: 'absolute', left: SOFT, top: -0.5, width: Math.max(long - 2 * SOFT, 0.5), height: 1, opacity: 0, backgroundColor: tint, boxShadow: `0px 0px ${BLUR}px ${SOFT}px ${tint}` }, style]} />
    </View>
  );
}

const DOT = { position: 'absolute', left: -HEAD[0] / 2, top: -HEAD[0] / 2, width: HEAD[0], height: HEAD[0], borderRadius: HEAD[0] / 2 } as const;

/** The light itself: gold while it is low, white once the sun is on it, and smaller as it gets far away. */
function Light({ t, width, floor }: { t: SharedValue<number>; width: number; floor: number }) {
  const at = useAnimatedStyle(() => {
    const now = rocket(t.value, width, floor);
    return { opacity: now.clear, transform: [{ translateX: now.x }, { translateY: now.y }, { scale: now.size / HEAD[0] }] };
  });
  const gold = useAnimatedStyle(() => ({ opacity: 1 - rocket(t.value, width, floor).lit }));
  const white = useAnimatedStyle(() => ({ opacity: rocket(t.value, width, floor).lit }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, opacity: 0 }, at]}>
      <Animated.View style={[DOT, { backgroundColor: '#FFE9C7', boxShadow: '0px 0px 5px 1px rgba(255,214,160,0.9), 0px 0px 14px 3px rgba(255,170,96,0.45)' }, gold]} />
      <Animated.View style={[DOT, { backgroundColor: '#FFFFFF', boxShadow: '0px 0px 5px 1px rgba(232,242,255,0.9), 0px 0px 16px 4px rgba(190,216,255,0.4)' }, white]} />
    </Animated.View>
  );
}

/**
 * `floor` is where the open sky ends on the screen, at the top of the line to ask on. `on` says it is dusk, the
 * only time one leaves the ground.
 */
export function Launch({ width, floor, on }: { width: number; floor: number; on: boolean }) {
  const focused = useIsFocused();
  // Milliseconds since the light left the ground.
  const t = useSharedValue(0);
  useEffect(() => {
    if (!focused || !on) return;
    let timer: ReturnType<typeof setTimeout>;
    const go = () => {
      next = Date.now() + SHOW + AGAIN;
      t.set(0);
      t.set(withTiming(SHOW, { duration: SHOW, easing: Easing.linear }));
      timer = setTimeout(go, SHOW + AGAIN);
    };
    const now = Date.now();
    if (!next) next = now + FIRST;
    timer = setTimeout(go, Math.max(next - now, 900));
    return () => clearTimeout(timer);
  }, [focused, on, t]);
  // One that has left the ground finishes its climb if dusk ends under it. Leaving Home ends it.
  useEffect(() => {
    if (!focused) return;
    return () => {
      cancelAnimation(t);
      t.set(0);
    };
  }, [focused, t]);
  return (
    <View aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none' }}>
      {PIECE.map((i) => (
        <Piece key={i} i={i} t={t} width={width} floor={floor} />
      ))}
      <Light t={t} width={width} floor={floor} />
    </View>
  );
}
