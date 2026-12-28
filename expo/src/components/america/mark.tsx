import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { type } from '../../theme';
import { Txt } from '../ui';

const STAR = 'M32 10.5l6.3 14.2 15.4 1.6-11.5 10.4 3.2 15.2L32 44.1l-13.4 7.8 3.2-15.2-11.5-10.4 15.4-1.6z';

/** America's tile: one white star on navy over a red foot. It is drawn here and belongs to no agency. */
export function AmericaTile({ size = 38 }: { size?: number }) {
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, overflow: 'hidden' }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect width={64} height={64} fill="#14305F" />
        <Rect y={57} width={64} height={7} fill="#C8313E" />
        <Path d={STAR} fill="#FFFFFF" />
      </Svg>
    </View>
  );
}

export function AmericaName({ size, color = '#FFFFFF' }: { size: number; color?: string }) {
  return <Txt style={[type(size, size * 1.15, 800, color), { letterSpacing: -size * 0.03 }]}>America</Txt>;
}
