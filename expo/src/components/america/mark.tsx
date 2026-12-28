import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { title } from '../../look';
import { useFeature } from '../../store';
import { Txt } from '../ui';

// The flag's own red and blue, as the State Department gives them for a screen.
const RED = '#B31942';
const BLUE = '#0A3161';

function star(cx: number, cy: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 ? r * 0.382 : r;
    return `${i ? 'L' : 'M'}${(cx + reach * Math.cos(a)).toFixed(2)} ${(cy + reach * Math.sin(a)).toFixed(2)}`;
  }).join('') + 'Z';
}

/** The flag drawn into a box: thirteen stripes, and fifty stars in a union that takes `union` of the width. */
function flag(w: number, h: number, union: number) {
  const stripe = h / 13;
  const stripes = Array.from({ length: 7 }, (_, i) => `M0 ${(2 * i * stripe).toFixed(3)}H${w}v${stripe.toFixed(3)}H0Z`).join('');
  const field = { w: w * union, h: stripe * 7 };
  const stars = Array.from({ length: 9 }, (_, row) =>
    Array.from({ length: row % 2 ? 5 : 6 }, (_, i) => star((field.w / 12) * (row % 2 ? 2 + 2 * i : 1 + 2 * i), (field.h / 10) * (1 + row), field.h * 0.0616)).join(''),
  ).join('');
  return { stripes, field, stars };
}

const TILE = flag(64, 64, 0.5);
const FLAG = flag(30, 20, 0.4);

/** America's tile: the flag, corner to corner. It is the app's icon wherever the phone or another app shows one. */
export function AmericaTile({ size = 38 }: { size?: number }) {
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Path d={TILE.stripes} fill={RED} />
        <Rect width={TILE.field.w} height={TILE.field.h} fill={BLUE} />
        <Path d={TILE.stars} fill="#FFFFFF" />
      </Svg>
    </View>
  );
}

/** The flag by itself, as it sits in the corner of America's own screens. */
export function Flag({ width = 30 }: { width?: number }) {
  return (
    <Svg aria-hidden width={width} height={(width * 2) / 3} viewBox="0 0 30 20">
      <Defs>
        <ClipPath id="flag-edge">
          <Rect width={30} height={20} rx={1.8} />
        </ClipPath>
      </Defs>
      <G clipPath="url(#flag-edge)">
        <Rect width={30} height={20} fill="#FFFFFF" />
        <Path d={FLAG.stripes} fill={RED} />
        <Rect width={FLAG.field.w} height={FLAG.field.h} fill={BLUE} />
        <Path d={FLAG.stars} fill="#FFFFFF" />
      </G>
      <Rect x={0.25} y={0.25} width={29.5} height={19.5} rx={1.6} fill="none" stroke="rgba(13,20,36,0.16)" strokeWidth={0.5} />
    </Svg>
  );
}

/** The app's name, for the places that say it: the opening screen and the welcome. */
export function AmericaName({ size, color }: { size: number; color?: string }) {
  const america = useFeature('americaFont');
  return <Txt style={title(size, Math.round(size * 1.2), america, color)}>America</Txt>;
}
