import { Image, View } from 'react-native';

import { Txt } from '../components/ui';
import { type } from '../theme';

const marks = {
  ssa: require('../../assets/marks/ssa.png'),
  va: require('../../assets/marks/va.png'),
  irs: require('../../assets/marks/irs-seal.png'),
  dws: require('../../assets/marks/dws.png'),
  login: require('../../assets/marks/login.png'),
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
        <Printed key={name} name={name} width={size} />
      ))}
    </View>
  );
}

const SENDERS: Record<string, Name> = { irs: 'irs', state: 'state', 'utah-dws': 'dws', login: 'login' };

export function SenderSeal({ sender, size = 38 }: { sender: { agency: string; from: string }; size?: number }) {
  const name = SENDERS[sender.agency];
  if (name) {
    return (
      <View aria-hidden style={{ width: size, height: size, borderRadius: name === 'login' ? size * 0.22 : 0, overflow: 'hidden' }}>
        <Printed name={name} width={size} />
      </View>
    );
  }
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#14213D', alignItems: 'center', justifyContent: 'center' }}>
      <Txt allowFontScaling={false} style={type(size * 0.4, size * 0.52, 700, '#FFFFFF')}>{sender.from.slice(0, 1).toUpperCase()}</Txt>
    </View>
  );
}
