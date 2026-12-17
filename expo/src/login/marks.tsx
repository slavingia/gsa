import { Image, View } from 'react-native';

const marks = {
  ssa: require('../../assets/marks/ssa.png'),
  va: require('../../assets/marks/va.png'),
  irs: require('../../assets/marks/irs.png'),
  state: require('../../assets/marks/state.png'),
  white: require('../../assets/marks/login-white.png'),
};

type Name = keyof typeof marks;

const SEALS: Name[] = ['ssa', 'va', 'irs', 'state'];

function Printed({ name, width, height = width, onLoad }: { name: Name; width: number; height?: number; onLoad?: () => void }) {
  return <Image aria-hidden accessible={false} source={marks[name]} resizeMode="contain" fadeDuration={0} onLoad={onLoad} style={{ width, height }} />;
}

export const WORDMARK = 34 / 252;

export function Wordmark({ width = 252, onLoad }: { width?: number; onLoad?: () => void }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Login.gov" style={{ alignItems: 'center' }}>
      <Printed name="white" width={width} height={width * WORDMARK} onLoad={onLoad} />
    </View>
  );
}

export function Seals({ size = 46 }: { size?: number }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Social Security, Veterans Affairs, the IRS and the State Department" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
      {SEALS.map((name) => (
        <View key={name} aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: name === 'irs' ? '#003C71' : 'transparent', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Printed name={name} width={name === 'irs' ? size * 0.86 : size} height={size} />
        </View>
      ))}
    </View>
  );
}

export const OPEN_MS = 600;
export const PHONE_MS = 320;
export const LIFT_MS = 160;
export const CLOSE_MS = 400;
export const DISTANCE = 4.5;

export function travel(ms: number, duration: number) {
  'worklet';
  if (ms <= 0) return 0;
  if (ms >= duration) return 1;
  const t = ms / duration;
  const ramp = 0.2;
  const x = Math.min(t, 1 - t);
  const distance = (x < ramp ? (x * x) / (2 * ramp) : x - ramp / 2) / (1 - ramp);
  return t <= 0.5 ? distance : 1 - distance;
}

export function flip(ms: number, closing = false) {
  'worklet';
  const turned = closing ? 1 - travel(ms, CLOSE_MS) : travel(ms, OPEN_MS);
  const angle = 180 * turned;
  const radians = Math.PI * turned;
  const depth = turned === 1 ? 0 : Math.sin(radians);
  const reach = Math.cos(radians);
  const magnification = DISTANCE / (DISTANCE - depth);
  const edge = 0.75 * reach - 0.25;
  const offset = reach * magnification;
  return { angle, spine: edge - offset, offset, depth, magnification };
}
