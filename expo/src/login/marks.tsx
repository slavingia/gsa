import { Image, View } from 'react-native';

// America's mark for a dark ground: the flag, then the name in the serif, in white. `scripts/make_flag.py` draws it,
// and the launch image and the web boot mark are the same picture.
const MARK = require('../../assets/marks/america-white.png');

export const WORDMARK = 139 / 907;

export function Wordmark({ width, onLoad }: { width: number; onLoad?: () => void }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="America" style={{ alignItems: 'center' }}>
      <Image aria-hidden accessible={false} source={MARK} resizeMode="contain" fadeDuration={0} onLoad={onLoad} style={{ width, height: width * WORDMARK }} />
    </View>
  );
}
