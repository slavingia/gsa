import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { RESIDENT } from '../../issuance/kit/profiles.mjs';
import { useIssued, usePersona } from '../../store';
import { type } from '../../theme';
import { Portrait, StateTile } from '../marks';
import { Txt } from '../ui';
import type { Print } from './geometry';

const hills = 'M-4 150Q40 118 86 132T170 112T262 126T356 98V225H-4Z';
const ridge = 'M-4 176Q62 150 120 164T236 150T356 158V225H-4Z';
const rays = Array.from({ length: 22 }, (_, i) => `M300 36L${-20 + i * 22} 225`).join('');
const strata = Array.from({ length: 16 }, (_, i) => `M-4 ${92 + i * 9}Q90 ${70 + i * 8} 180 ${96 + i * 9}T356 ${84 + i * 9}`).join('');

const date = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

const LOOK = {
  calid: {
    colors: ['#FBF3DC', '#F1DFB1', '#E2CC92'] as const,
    ink: '#1D2F52',
    soft: '#5B4A1E',
    band: ['#1D3F73', '#2B5C8A'] as const,
    bandInk: '#FFFFFF',
    state: 'CALIFORNIA',
    kind: 'Identification card',
    footer: 'California DMV',
    code: 'CA',
    tile: '#1D3F73',
  },
  sedi: {
    colors: ['#24407A', '#1A2E60', '#121F47'] as const,
    ink: '#FFFFFF',
    soft: '#C9D6F2',
    band: ['#F2C94C', '#E0A526'] as const,
    bandInk: '#1A2247',
    state: 'UTAH',
    kind: 'Digital identity',
    footer: 'State of Utah',
    code: 'UT',
    tile: '#F2C94C',
  },
};

export function StateIdFace({ design, frame: { unit }, details = 'full', pocket }: Print & { design: 'calid' | 'sedi' }) {
  const person = usePersona();
  const held = useIssued()[design];
  const look = LOOK[design];
  const canceled = held?.status === 'canceled';
  const small = unit < 290;
  const scale = unit / 350;
  const photo = Math.round(88 * scale);
  const header = pocket || (small ? 30 : 48);
  const label = type(small ? 11 : 12, small ? 14 : 16, 600, look.soft);
  const value = type(small ? 12 : 14, small ? 16 : 18, 600, look.ink);
  const california = design === 'calid';
  const address = california ? `${RESIDENT.california.address}, ${RESIDENT.california.city}, CA ${RESIDENT.california.postal_code}` : `${RESIDENT.utah.address}, ${RESIDENT.utah.city}, UT ${RESIDENT.utah.postal_code}`;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <LinearGradient colors={look.colors} start={{ x: 0.1, y: 0 }} end={{ x: 0.92, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg aria-hidden width="100%" height="100%" viewBox="0 0 350 221" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        {california ? (
          <>
            <Path d={rays} stroke="#FFFFFF" strokeWidth={5} strokeOpacity={0.2} fill="none" />
            <Path d={hills} fill="#C79A3A" opacity={0.2} />
            <Path d={ridge} fill="#8A6B22" opacity={0.16} />
          </>
        ) : (
          <>
            <Path d={strata} stroke="#F2C94C" strokeWidth={0.8} strokeOpacity={0.2} fill="none" />
            <Path d={hills} fill="#FFFFFF" opacity={0.05} />
          </>
        )}
      </Svg>
      <View style={{ height: header, gap: 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: pocket ? 16 : unit * 0.04 }}>
        <StateTile size={Math.min(30, header - 9)} code={look.code} color={california ? look.tile : '#FFFFFF22'} />
        <Txt style={[type(small ? 14 : 17, 22, 800, look.ink), { letterSpacing: 1.1 }]}>{look.state}</Txt>
        <Txt style={[type(small ? 12.5 : 14.5, 19, 600, look.ink), { flex: 1, textAlign: 'right' }]}>{look.kind}</Txt>
      </View>
      <View style={{ flex: 1, paddingHorizontal: unit * 0.048, justifyContent: 'space-evenly', paddingBottom: small ? 4 : 9, opacity: canceled ? 0.45 : 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 10 : 15 }}>
          <View style={{ padding: 1.5, backgroundColor: california ? '#FFFDF5' : '#FFFFFF33', borderRadius: 3 }}>
            <Portrait size={photo} square />
          </View>
          <View style={{ gap: small ? 1 : 4, flex: 1 }}>
            <Txt style={[type(small ? 17 : 23, small ? 19 : 28, 700, look.ink), { letterSpacing: -0.5 }]}>{person.name}</Txt>
            {details === 'age' ? (
              <>
                <Txt style={type(small ? 17 : 21, small ? 21 : 26, 700, look.ink)}>21 or older</Txt>
                <Txt style={label}>Age and photo</Txt>
              </>
            ) : (
              <>
                {california ? <Txt style={value}><Txt style={label}>No.  </Txt>{held?.number ?? RESIDENT.california.document_number}</Txt> : null}
                <Txt style={value}><Txt style={label}>DOB  </Txt>{date(RESIDENT.birth_date)}</Txt>
                <Txt style={value}><Txt style={label}>{california ? 'Valid until  ' : 'Resident of  '}</Txt>{california ? date(RESIDENT.california.expiry_date) : 'Utah'}</Txt>
              </>
            )}
          </View>
        </View>
        {details === 'full' ? <Txt style={[value, { fontSize: small ? 11 : 13 }]}>{address}</Txt> : null}
      </View>
      {canceled ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: header, bottom: small ? 19 : 27, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ borderWidth: 2, borderColor: '#9B1C1C', borderRadius: 6, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: '#FFFFFFE6', transform: [{ rotate: '-8deg' }] }}>
            <Txt style={[type(small ? 16 : 20, small ? 20 : 26, 800, '#9B1C1C'), { letterSpacing: 1.6 }]}>CANCELED</Txt>
          </View>
        </View>
      ) : null}
      <LinearGradient colors={look.band} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ height: small ? 19 : 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: unit * 0.048 }}>
        <Txt style={[type(small ? 11 : 12.5, 16, 600, look.bandInk), { letterSpacing: 0.22 }]}>{look.footer}</Txt>
        <Txt style={type(small ? 11 : 12, 14, 700, look.bandInk)}>{canceled ? 'Not valid' : 'Not a driver’s license'}</Txt>
      </LinearGradient>
    </View>
  );
}
