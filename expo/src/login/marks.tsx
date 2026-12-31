import { Image, View } from 'react-native';

import { dark } from './appearance';

// America's mark: the flag, then the name in the serif, white for the dark look and the page's ink for the light one.
// `scripts/make_flag.py` draws both, and the launch image and the web boot mark are the same pictures.
const WHITE = require('../../assets/marks/america-white.png');
const INK = require('../../assets/marks/america-ink.png');

export const WORDMARK = 139 / 907;

export function Wordmark({ width, onLoad }: { width: number; onLoad?: () => void }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="America" style={{ alignItems: 'center' }}>
      <Image aria-hidden accessible={false} source={dark ? WHITE : INK} resizeMode="contain" fadeDuration={0} onLoad={onLoad} style={{ width, height: width * WORDMARK }} />
    </View>
  );
}
