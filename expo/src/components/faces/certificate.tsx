import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PRINT, title } from '../../look';
import { useFeature } from '../../store';
import { type } from '../../theme';
import { LinearGradient } from '../gradient';
import { Mark, PrintedMark, StateTile } from '../marks';
import { Stamp } from '../stamp';
import { Icon, Seal, Txt } from '../ui';
import type { Print } from './geometry';
import { type Statement, useRecord, wave as fan } from './statement';
import { statements } from './stock';

// How America prints a statement card: ivory stock inside a frame engraved in one ink, a gold seal, and the words in
// ink. It follows the certificates in Treasury's Trump Accounts app in spirit. The drawing is ours: a braid of two
// waves and a ring at each corner, worked out from the card's size, so the frame stays as thick on a short card.
export const IVORY = '#F6F3EA';
const FOIL = { fill: '#B5975A', foil: '#C9AE73', check: '#FFFFFF' };

const n = (value: number) => +value.toFixed(2);

/** A wave of `count` half turns from `a` to `b`, along the top or down a side. */
function wave(a: number, b: number, at: number, lift: number, count: number, upright: boolean) {
  const step = n((b - a) / count);
  return upright
    ? `M${n(at)} ${a}q${-lift} ${step / 2} 0 ${step}${`t0 ${step}`.repeat(count - 1)}`
    : `M${a} ${n(at)}q${step / 2} ${-lift} ${step} 0${`t${step} 0`.repeat(count - 1)}`;
}

const drawn = new Map<string, { frame: string; braid: string; fine: string; rings: string }>();

export function engraving(width: number, height: number, band: number) {
  const key = `${width} ${height} ${band}`;
  const made = drawn.get(key);
  if (made) return made;
  const mid = band * 0.54;
  const lift = band * 0.44;
  const corner = band + 4;
  const even = (length: number) => Math.max(2, 2 * Math.round(length / (band * 0.92)));
  const across = even(width - 2 * corner);
  const down = even(height - 2 * corner);
  const sides = (rise: number, times: number) =>
    [rise, -rise]
      .map((l) => wave(corner, width - corner, mid, l, across * times, false) + wave(corner, width - corner, height - mid, l, across * times, false) + wave(corner, height - corner, mid, l, down * times, true) + wave(corner, height - corner, width - mid, l, down * times, true))
      .join('');
  const at = band * 0.8;
  const rings = [[at, at], [width - at, at], [at, height - at], [width - at, height - at]]
    .map(([x, y]) => [0.1, 0.22, 0.34].map((part) => n(band * part)).map((r) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(''))
    .join('');
  const r = 5;
  const inner = `M${band + r} ${band}H${width - band - r}a${r} ${r} 0 0 1 ${r} ${r}V${height - band - r}a${r} ${r} 0 0 1 ${-r} ${r}H${band + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${band + r}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  const art = { frame: `M0 0H${width}V${height}H0Z${inner}`, braid: sides(lift, 1), fine: sides(lift / 2, 2), rings };
  drawn.set(key, art);
  return art;
}

/** Treasury's seal struck in gold, for what Treasury holds or sends. */
function Coin({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient colors={['#EAD6A2', '#C3A566', '#A08242']} start={{ x: 0.2, y: 0.08 }} end={{ x: 0.85, y: 0.96 }} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: 1, borderColor: '#8F733A' }]} />
      <View style={{ position: 'absolute', left: 2, top: 2, right: 2, bottom: 2, borderRadius: size / 2, borderWidth: 1, borderColor: 'rgba(255,244,214,0.55)' }} />
      <PrintedMark name="treasury" width={size * 0.84} tint="#6F5826" />
    </View>
  );
}

export function CertificateFace(props: Print & { design: Statement }) {
  const { design, frame, pocket, stamp, quiet, delay = 0 } = props;
  const { title: name, mark, ink, deep } = statements[design];
  const { subject, detail, tag } = useRecord(props);
  const america = useFeature('americaFont');
  const { width, height, unit } = frame;
  const small = unit < 300;
  const slim = unit < 244;
  const band = slim ? 9 : 12;
  const art = engraving(width, height, band);
  const size = Math.round(unit * 0.143);
  const rail = Math.round(width * 0.212);
  const pad = band + (small ? 7 : 9);
  const seam = width - band - rail;
  const emblem = Math.round(Math.min(pocket ? 26 : 30, height * 0.2));
  // A phone shrinks a long line to fit. A browser cannot, so a long answer is set smaller by its length.
  const big = slim ? 18 : small ? 21 : 25;
  const fits = Math.min(big, Math.max(big * 0.7, Math.floor((width - pad - rail - band - 6) / (Math.max(1, subject?.length ?? 1) * 0.545) * 2) / 2));
  return (
    <View style={{ flex: 1, backgroundColor: IVORY }}>
      <View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
        <LinearGradient colors={['#FAF7EF', '#F1EDE1']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
        <Svg width="100%" height="100%" viewBox="0 0 350 148" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          <Path d={fan} fill="none" stroke={ink} strokeWidth={0.8} opacity={0.17} />
        </Svg>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill}>
          <Path d={`M${seam} ${pocket ? pocket + 12 : band + 10}V${height - band - 10}`} stroke={ink} opacity={0.5} strokeDasharray="2 3.5" />
          <Path d={art.frame} fill={ink} fillRule="evenodd" />
          <Path d={art.braid} fill="none" stroke="#FFFFFF" strokeWidth={0.8} opacity={0.78} />
          <Path d={art.fine} fill="none" stroke="#FFFFFF" strokeWidth={0.5} opacity={0.5} />
          <Path d={art.rings} fill="none" stroke="#FFFFFF" strokeWidth={0.7} opacity={0.8} />
        </Svg>
      </View>
      <View style={{ height: pocket ?? height * 0.36, paddingTop: band - (pocket ? 1 : 0), paddingHorizontal: pad, flexDirection: 'row', gap: small ? 6 : 9, alignItems: 'center' }}>
        {design === 'marriage' ? <StateTile size={emblem} /> : <Mark name={mark} size={emblem} />}
        <Txt numberOfLines={1} style={[title(design === 'traveler' ? (small ? 12 : 14) : small ? 14 : 16, 20, america, deep), { flexShrink: 1 }]}>{name}</Txt>
        {pocket ? <Txt numberOfLines={1} style={[type(13, 18, 600, deep), { flex: 1, textAlign: 'right' }]}>{tag}</Txt> : null}
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingBottom: band + height * 0.04 }}>
        <View style={{ flex: 1, paddingLeft: pad, paddingRight: rail + band + 6, gap: height * 0.024 }}>
          <Txt numberOfLines={1} adjustsFontSizeToFit style={title(fits, slim ? 22 : small ? 26 : 31, america, PRINT.ink)}>{subject}</Txt>
          {unit < 209 ? null : <Txt numberOfLines={1} style={type(slim ? 11 : small ? 11.5 : 13.5, small ? 15 : 18, 500, deep)}>{detail}</Txt>}
        </View>
      </View>
      <View style={{ position: 'absolute', right: band, width: rail, top: pocket || band, bottom: band, justifyContent: 'center', alignItems: 'center', gap: 4 }}>
        {design === 'medicaid' && tag === 'In review'
          ? <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: deep, alignItems: 'center', justifyContent: 'center' }}><Icon name="clock" size={size * 0.6} color={deep} sw={2.1} /></View>
          : stamp
            ? <Stamp size={size} {...FOIL} quiet={quiet} delay={delay + 430} />
            : design === 'account' || design === 'refund'
              ? <Coin size={size} />
              : design === 'traveler' || design === 'delegate'
                ? <PrintedMark name={design === 'traveler' ? 'army' : 'gsa'} width={size} />
                : <Seal size={size} {...FOIL} />}
        {!pocket ? <Txt style={[type(small ? 11.5 : 12.5, 16, 700, PRINT.ink), { textAlign: 'center' }]}>{tag}</Txt> : null}
      </View>
    </View>
  );
}
