import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { wordmark } from '../../look';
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

/**
 * The flag by itself: in the line to ask on, and before the app's name. On a light ground it has a hairline, so its
 * white stripes do not run into the page. On a dark one (`light`) it has no edge at all (Sahil, 2026-12-28).
 */
export function Flag({ width = 30, light }: { width?: number; light?: boolean }) {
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
      {light ? null : <Rect x={0.25} y={0.25} width={29.5} height={19.5} rx={1.6} fill="none" stroke="rgba(13,20,36,0.16)" strokeWidth={0.5} />}
    </Svg>
  );
}

/**
 * The app's name. It is a mark, not a line of type: always the serif, whichever font the screens are in (see
 * `wordmark`). Shown where the app is named: beside the flag in `AmericaMark`, on the welcome and on the button another app shows for it.
 */
export function AmericaName({ size, color }: { size: number; color?: string }) {
  return <Txt style={wordmark(size, color)}>America</Txt>;
}

/**
 * The room on each side of the flag where the mark follows words on a button, as in “Login with”, the flag, “America”.
 * The flag stands between two words there and needs more air than it has before the name alone (Sahil, 2026-12-29:
 * “More margin left and right of flag”). The page that plays the computer has the same number, in `.am-go`.
 */
export const flagRoom = (size: number) => Math.round(size * 0.7);

/**
 * America's mark: the flag first, then the name. It is the same wherever the app is named, in its own corner and on
 * the button another agency's app shows for it. `size` is the height of a line of ordinary type beside it, and
 * `light` is for a dark ground, and `ink` is for a ground that is pale at every hour, where the night's ink would not show.
 * `after` is for a mark that follows words on a button: the name then starts a point closer to the flag than the
 * words end, because its A leans away from it.
 */
export function AmericaMark({ size = 20, light, ink, after }: { size?: number; light?: boolean; ink?: string; after?: boolean }) {
  return (
    <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: after ? flagRoom(size) - 1 : Math.round(size * 0.4) }}>
      <Flag width={Math.round(size * 1.45)} light={light} />
      <AmericaName size={size} color={light ? '#FFFFFF' : ink} />
    </View>
  );
}

/**
 * The words of a button that ends in the app's name, without the name: “Open” for “Open America”. Nothing for any
 * other button. Such a button draws the name as the mark, the flag and then America in the serif (Sahil,
 * 2026-12-29: it “should always use 🇺🇸 and serif America”), so no button spells the name out in its own type.
 */
export function beforeAmerica(label: string) {
  return label.endsWith(' America') ? label.slice(0, -' America'.length) : null;
}

/**
 * A button's words where they end in the app's name: the words in the button's own type, then the mark. `ink` is
 * the colour of those words, so the name matches them, and a white one says the button is dark.
 */
export function ThenAmerica({ words, size, ink }: { words: ReactNode; size: number; ink: string }) {
  const white = /^#f{3}(f{3})?$/i.test(ink);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: flagRoom(size) }}>
      {words}
      <AmericaMark size={size} light={white} ink={white ? undefined : ink} after />
    </View>
  );
}
