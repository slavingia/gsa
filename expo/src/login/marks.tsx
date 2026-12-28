import { Image, View } from 'react-native';

const marks = {
  ssa: require('../../assets/marks/ssa.png'),
  va: require('../../assets/marks/va.png'),
  irs: require('../../assets/marks/irs-seal.png'),
  state: require('../../assets/marks/state.png'),
  white: require('../../assets/marks/login-white.png'),
};

type Name = keyof typeof marks;

const SEALS: Name[] = ['ssa', 'va', 'irs', 'state'];

function Printed({ name, width, height, onLoad }: { name: Name; width: number; height: number; onLoad?: () => void }) {
  return <Image aria-hidden accessible={false} source={marks[name]} resizeMode="contain" fadeDuration={0} onLoad={onLoad} style={{ width, height }} />;
}

export const WORDMARK = 34 / 252;

export function Wordmark({ width, onLoad }: { width: number; onLoad?: () => void }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Login.gov" style={{ alignItems: 'center' }}>
      <Printed name="white" width={width} height={width * WORDMARK} onLoad={onLoad} />
    </View>
  );
}

export function Seals() {
  const size = 46;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Social Security, Veterans Affairs, the IRS and the State Department" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
      {SEALS.map((name) => (
        // The IRS’s is its app’s icon: the seal alone on the app’s blue, as `Mark` draws it in the concept.
        <View key={name} aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: name === 'irs' ? '#004C97' : 'transparent', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Printed name={name} width={name === 'irs' ? size * 0.7 : size} height={name === 'irs' ? size * 0.7 : size} />
        </View>
      ))}
    </View>
  );
}
