// Still building blocks: text, icons, the seal, sheets and rows. Anything that moves lives in motion.tsx and friends.
import { createContext, use, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, SvgXml } from 'react-native-svg';

import type { Haptic, Sfx } from '../feel';
import { useShort } from '../frame';
import { C, look, onPage, type } from '../theme';
import { Tap } from './motion';

/** Text that follows the phone's text size setting, up to a point where the cards still hold together. */
export function Txt(props: TextProps) {
  return <Text maxFontSizeMultiplier={1.3} {...props} />;
}

// ---------------------------------------------------------------- icons
const ICONS = {
  home: '<path d="M3.5 11.5 12 4.5l8.5 7M6 10v9.5h12V10M10 19.5v-5h4v5"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18M7 15h4"/>',
  folder: '<path d="M3 18.5V6.7a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 11h18"/>',
  share: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8"/>',
  activity: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9.5 8.5h5M9.5 12.5h5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  info: '<circle cx="12" cy="12" r="9.3"/><path d="M12 7v.1M10.5 11h1.5v6m-1.7 0h3.4"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  export: '<path d="M7.5 10H5a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 5 21h14a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 19 10h-2.5M12 15V2.5m-4 4 4-4 4 4"/>',
  download: '<path d="M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3M12 3v12m-5-5 5 5 5-5"/>',
  up: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
  down: '<path d="M12 4v16m-7-7 7 7 7-7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  spouse: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-3.3 2.7-6 6-6 1.6 0 3 .6 4 1.6 1-1 2.4-1.6 4-1.6 3.3 0 6 2.7 6 6"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.7A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.3c0 5.3-7 9.7-7 9.7z"/>',
  doc: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
  passport: '<rect x="5" y="2.800" width="14" height="18.400" rx="2.400"/><circle cx="12" cy="10.300" r="3.400"/><path d="M9.300 17h5.400"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h2M13.5 12h2M8.5 16h2M13.5 16h2"/>',
  health: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6zM12 8.5v6M9 11.5h6"/>',
  bank: '<path d="M4 9.5l8-5 8 5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M4 19.5h16"/>',
  building: '<path d="M4 20h16M6 20V9l6-4 6 4v11M10 20v-6h4v6"/>',
  person: '<circle cx="12" cy="8.5" r="4"/><path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5"/>',
  verify: '<circle cx="9" cy="7.5" r="3.7"/><path d="M2 20c0-4 3.1-6.5 7-6.5 1.1 0 2.1.2 3 .6M13.5 18l2.6 2.6 6-7"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>',
  plane: '<path d="M12 3c.8 0 1.4.7 1.4 1.6V9l7 4.2v1.9l-7-2v4.2l2.1 1.6V20L12 19.2 8.5 20v-1.1l2.1-1.6v-4.2l-7 2v-1.9l7-4.2V4.6C10.6 3.7 11.2 3 12 3z"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5.5 16c.4-1.6 1.5-2.4 3-2.4s2.6.8 3 2.4M14.5 10h3.5M14.5 13.5h3.5"/>',
  sound: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  haptic: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6M2 10.5v3M22 10.5v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.8 2.6"/>',
  alert: '<path d="M12 6v7.200M12 17.400v.100"/>',
  replay: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.500 6.5L20.5 7"/>',
  inbox: '<path d="M3.5 13.5 6 6.200a1.800 1.800 0 0 1 1.700-1.200h8.600a1.800 1.800 0 0 1 1.700 1.200l2.500 7.300v4a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.500 13.500h4.800l1.100 2.500h5.200l1.100-2.500h4.800"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 20.800a2.200 2.200 0 0 0 4 0"/>',
  print: '<path d="M7 8V3.5h10V8M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v6.5H7z"/>',
  computer: '<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M8.500 20h7M12 16.500V20"/>',
  pin: '<path d="M12 21s-6.500-5.500-6.500-10.400a6.500 6.500 0 0 1 13 0C18.500 15.500 12 21 12 21z"/><circle cx="12" cy="10.500" r="2.300"/>',
  gear: '<path d="M10.60 2.70L13.40 2.70L13.79 5.23L15.52 5.95L17.58 4.44L19.56 6.42L18.05 8.48L18.77 10.21L21.30 10.60L21.30 13.40L18.77 13.79L18.05 15.52L19.56 17.58L17.58 19.56L15.52 18.05L13.79 18.77L13.40 21.30L10.60 21.30L10.21 18.77L8.48 18.05L6.42 19.56L4.44 17.58L5.95 15.52L5.23 13.79L2.70 13.40L2.70 10.60L5.23 10.21L5.95 8.48L4.44 6.42L6.42 4.44L8.48 5.95L10.21 5.23Z"/><circle cx="12" cy="12" r="3"/>',
  grid: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.700"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.700"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.700"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.700"/>',
  spark: '<path d="M12 3.500l1.800 5a2.200 2.200 0 0 0 1.300 1.300l5 1.800-5 1.800a2.200 2.200 0 0 0-1.300 1.300l-1.800 5-1.800-5a2.200 2.200 0 0 0-1.300-1.300l-5-1.800 5-1.800a2.200 2.200 0 0 0 1.300-1.300z"/>',
  towallet: '<path d="M12.5 7H5.5A2.5 2.5 0 0 0 3 9.5v7A2.5 2.5 0 0 0 5.5 19h11a2.5 2.5 0 0 0 2.5-2.5V13"/><path d="M3 11.5h9.5M7 15.5h3"/><path d="M18.5 3.5v6M15.5 6.5h6"/>',
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color = C.ink, sw = 1.9 }: { name: IconName; size?: number; color?: string; sw?: number }) {
  const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return <SvgXml aria-hidden accessible={false} xml={xml} style={{ position: 'relative' }} width={size} height={size} />;
}

const ROSETTE =
  'M' +
  Array.from({ length: 24 }, (_, i) => {
    const r = i % 2 === 0 ? 10.8 : 9.5;
    const a = ((i * 15 - 90) * Math.PI) / 180;
    return `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`;
  }).join('L') +
  'Z';

/** The printed seal that marks a verified credential. */
export function Seal({ size = 50, fill = C.seal, check = '#FFFFFF', foil }: { size?: number; fill?: string; check?: string; /** A paler disc inside, as on a foil seal. */ foil?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Verified">
      <Path d={ROSETTE} fill={fill} stroke={fill} strokeWidth={1.1} strokeLinejoin="round" />
      {foil ? <Circle cx={12} cy={12} r={7.6} fill={foil} stroke="rgba(72,52,10,0.3)" strokeWidth={0.5} /> : null}
      <Path d="M7.7 12.4l3 3 5.7-6.2" fill="none" stroke={check} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ---------------------------------------------------------------- text on the page
export function Intro({ children }: { children: ReactNode }) {
  return <Txt style={[onPage(15.5, 21, 400, 'text'), { marginHorizontal: 24, marginTop: 8 }]}>{children}</Txt>;
}

export function Heading({ children, right, mt = 18 }: { children: string; right?: ReactNode; mt?: number }) {
  const short = useShort();
  // On a sky a heading is in the strongest ink there is, which reads on every colour of it.
  const sky = use(OnSky);
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 24, marginTop: short ? Math.min(mt, 8) : mt, marginBottom: short ? 3 : 5 }}>
      <Txt accessibilityRole="header" aria-level={2} style={onPage(15, 18, 600, sky ? 'title' : 'text')}>
        {children}
      </Txt>
      {right}
    </View>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <Txt style={[onPage(13.5, 19, 400, 'quiet'), { marginHorizontal: 24, marginTop: 12 }]}>{children}</Txt>;
}

// ---------------------------------------------------------------- sheets and rows
/** Whether what is drawn here lies on Home's sky, which shows through a sheet. `Screen` says so. */
export const OnSky = createContext(false);

// What the web can do of frosted glass: blur and brighten what is behind.
const FROSTED = Platform.OS === 'web' ? ({ backdropFilter: 'blur(22px) saturate(170%)' } as ViewStyle) : null;

/**
 * What a sheet, a tile or a pill is made of in America: the look's own sheet with a hairline round it, or frosted
 * glass where it lies on the sky.
 */
export function useSurface(): ViewStyle {
  const sky = use(OnSky);
  const l = look();
  if (!sky) return { backgroundColor: l.sheet, boxShadow: `0px 0px 0px 1px ${l.rim}, ${l.lift}` };
  const rim = l.night ? 'inset 0px 0px 0px 1px rgba(255,255,255,0.10), inset 0px 1px 0px rgba(255,255,255,0.10)' : `inset 0px 0px 0px 1px rgba(255,255,255,0.62), 0px 0px 0px 1px ${l.rim}`;
  return { backgroundColor: l.frost, boxShadow: `${rim}, ${l.lift}`, ...FROSTED };
}

/** A sheet that holds records and choices. The shadow sits on the outside so the inside can clip to the corners. */
export function Sheet({ children, style, mt = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; mt?: number }) {
  const surface = useSurface();
  if (!look().paper) {
    return (
      <View style={[styles.sheet, { marginTop: mt }]}>
        <View style={[styles.sheetInner, style]}>{children}</View>
      </View>
    );
  }
  // In America a sheet barely leaves the page: a hairline and a soft shadow.
  return (
    <View style={[styles.flat, surface, { marginTop: mt }]}>
      <View style={[styles.flatInner, style]}>{children}</View>
    </View>
  );
}

export function Tile({ children, size = 40 }: { children: ReactNode; size?: number }) {
  const l = look();
  return <View style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: l.tile, borderWidth: 1, borderColor: l.night ? 'rgba(255,255,255,0.06)' : 'rgba(20,33,61,0.07)', alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

export function IconTile({ name, size = 40 }: { name: IconName; size?: number }) {
  return (
    <Tile size={size}>
      <Icon name={name} size={size * 0.55} color={look().paper ? C.blue : '#1B3A6B'} />
    </Tile>
  );
}

export function MiniCard({ icon, bg, fg = '#FFFFFF' }: { icon: IconName; bg: string; fg?: string }) {
  return (
    <View style={{ width: 46, height: 31, borderRadius: 6, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}>
      <Icon name={icon} size={19} color={fg} />
    </View>
  );
}

type RowProps = {
  label?: string;
  left?: ReactNode;
  title: string;
  sub?: string;
  /** Keeps the line under the title to this many lines. */
  lines?: number;
  right?: ReactNode;
  first?: boolean;
  onPress?: () => void;
  checked?: boolean;
  tabStop?: boolean;
  minHeight?: number;
  sound?: Sfx | null;
  hap?: Haptic | null;
};

export function Row({ label, left, title, sub, lines, right, first, onPress, checked, tabStop = checked, minHeight = 64, sound, hap }: RowProps) {
  const short = useShort();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 16 }}>
      {left}
      <View style={{ flex: 1, minHeight: short ? Math.max(44, minHeight - 10) : minHeight, paddingVertical: short ? 4 : 8, paddingRight: 16, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 1 }}>
          <Txt style={type(16, 21, 600)}>{title}{sub || right ? ' ' : null}</Txt>
          {sub ? <Txt numberOfLines={lines} style={type(13.5, 18, 400, C.ink2)}>{sub}{right ? ' ' : null}</Txt> : null}
        </View>
        {right}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <Tap
      accessibilityRole={checked === undefined ? 'button' : 'radio'}
      accessibilityState={checked === undefined ? undefined : { checked }}
      tabIndex={tabStop === false ? -1 : 0}
      accessibilityLabel={label ?? (sub ? `${title}. ${sub}` : title)}
      onPress={onPress}
      scale={1}
      highlight={look().down}
      sound={sound}
      hap={hap}>
      {body}
    </Tap>
  );
}

export function Status({ children, color = C.green }: { children: string; color?: string }) {
  return <Txt style={type(13.5, 18, 600, color)}>{children}</Txt>;
}

export const chevron = <Icon name="next" size={18} sw={2.2} color="#718096" />;

const styles = StyleSheet.create({
  sheet: { borderRadius: 18, marginHorizontal: 20, backgroundColor: '#FFFFFF', shadowColor: '#030A1E', shadowOpacity: 0.4, shadowRadius: 13, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  sheetInner: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  flat: { borderRadius: 18, marginHorizontal: 20 },
  flatInner: { borderRadius: 18, overflow: 'hidden' },
});
