import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { cardholder } from '../../data';
import { usePersona } from '../../store';
import { type } from '../../theme';
import { LinearGradient } from '../gradient';
import { Mark, Portrait } from '../marks';
import { Txt } from '../ui';
import type { Print } from './geometry';
import { Surface } from './surface';

const lines = Array.from({ length: 34 }, (_, i) => {
  const y = 48 + i * 5.7;
  return `M-2 ${y}q68 ${i - 47} 167 1T357 ${y - 25}`;
}).join('');
const arcs = Array.from({ length: 24 }, (_, i) => `M${179 + 6 * i} 225q15 -118 ${186 - 5 * i} -93`).join('');

function UtahStock({ drop }: { drop: number }) {
  return (
    <>
      <LinearGradient colors={['#EDF5F7', '#CEE3EE', '#D9E6F2', '#BCD5E5']} start={{ x: 0.16, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg aria-hidden width="100%" height="100%" viewBox="0 0 350 221" preserveAspectRatio="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: drop }] }]}>
        <Path d="M-2 92L21 70 32 75 70 47 111 84 136 74 164 91 203 76 241 86 289 54 306 67 325 46 352 63V108H-2Z" fill="#649BB6" opacity={0.12} />
        <Path d="M248 84L289 54 306 67 325 46 352 63 327 58 321 64 317 62 306 78 291 63 281 73 279 68Z" fill="white" opacity={0.68} />
        <Path d={lines} stroke="#3B7B9A" strokeWidth={0.6} strokeOpacity={0.17} fill="none" />
        <Path d={arcs} stroke="#FFFFFF" strokeWidth={0.9} strokeOpacity={0.62} fill="none" />
      </Svg>
      <LinearGradient colors={['#FFFFFF55', '#FFFFFF00', '#FFFFFF44', '#FFFFFF00']} locations={[0, 0.32, 0.48, 0.7]} start={{ x: 0.05, y: 0 }} end={{ x: 1, y: 0.42 }} style={StyleSheet.absoluteFill} />
    </>
  );
}

function CarolinaStock({ drop }: { drop: number }) {
  return (
    <Surface colors={['#F2FBFF', '#D4EDF4', '#DCEDDB']} line="#86B6B7">
      <Svg aria-hidden width="100%" height="100%" viewBox="0 0 350 221" preserveAspectRatio="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: drop }] }]}>
        <Path d="M-4 109Q28 104 55 78Q88 61 143 99Q176 125 204 85T285 71Q316 80 355 45V165H-4Z" fill="#4E8FA2" opacity={0.15} />
        <Path d="M-6 176Q58 111 121 137T229 130T358 92V221H-6Z" fill="#548159" opacity={0.16} />
        <Path d="M-4 158Q51 147 85 161T195 169T358 144V221H-4Z" fill="#8CA13F" opacity={0.14} />
        <Path transform="translate(10 -5)" d="M296 84Q271 77 278 65T300 75Q290 45 308 49T307 75Q335 61 334 78T306 86Q310 108 296 104T296 84Z" fill="#FFFFFF" opacity={0.82} />
        <Path transform="translate(10 -5)" d="M297 80a5 5 0 1 0 10 0a5 5 0 1 0-10 0" fill="#C8B569" />
      </Svg>
    </Surface>
  );
}

// Our own drawing: the coast and its hills in dry-season gold. The DMV’s card, its bear and its seal are not copied.
function CaliforniaStock({ drop }: { drop: number }) {
  return (
    <Surface colors={['#F6FAFD', '#DCEAF4', '#F7EBCB']} line="#8FA9BE">
      <Svg aria-hidden width="100%" height="100%" viewBox="0 0 350 221" preserveAspectRatio="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: drop }] }]}>
        <Path d="M-4 128Q40 96 84 112T170 100T262 92T354 74V221H-4Z" fill="#6E93B4" opacity={0.16} />
        <Path d="M-4 158Q58 122 118 142T236 128T354 112V221H-4Z" fill="#D9A93C" opacity={0.2} />
        <Path d="M-4 184Q70 156 150 172T354 150V221H-4Z" fill="#C98A2B" opacity={0.18} />
      </Svg>
    </Surface>
  );
}

const blue = '#0D375E';
const navy = '#122C4C';

export function LicenseFace({ frame: { unit }, details = 'full', pocket }: Print) {
  const person = usePersona();
  const { number, expires, agency, category } = person.license;
  const utah = person.id === 'jordan';
  const california = person.license.state === 'California';
  const small = unit < 290;
  const scale = unit / 350;
  const photo = Math.round(91 * scale);
  const header = pocket || (small ? 30 : 48);
  const drop = Math.max(0, (pocket ?? 0) - 36);
  const label = type(small ? 11 : 12, small ? 14 : 16, 600, blue);
  const value = type(small ? 12 : 14, small ? 16 : 18, 600, navy);
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      {utah ? <UtahStock drop={drop} /> : california ? <CaliforniaStock drop={drop} /> : <CarolinaStock drop={drop} />}
      <View style={{ height: header, gap: 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: pocket ? 16 : unit * 0.04 }}>
        {california ? null : <Mark name={utah ? 'utah' : 'nc'} size={Math.min(34, header - 7)} />}
        <Txt style={[type(small ? 15 : utah || california ? 18 : 15, 22, 800, '#181E4A'), { letterSpacing: utah || california ? 1.3 : 0.3 }]}>{utah ? 'UTAH' : california ? 'CALIFORNIA' : small ? 'NC' : 'NORTH CAROLINA'}</Txt>
        <Txt style={[type(small || !utah ? 13 : 15, 19, 600, navy), { flex: 1, textAlign: 'right' }]}>{utah ? 'Driver’s license' : 'Driver license'}</Txt>
      </View>
      <View style={{ position: 'absolute', right: unit * 0.035, bottom: unit * 0.095 }}>
        <Portrait size={unit * 0.168} ghost />
      </View>
      <View style={{ flex: 1, paddingHorizontal: unit * 0.048, justifyContent: 'space-evenly', paddingBottom: small ? 4 : 9 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 10 : 15 }}>
          <View style={{ padding: 1.5, backgroundColor: '#F7FCFF', borderRadius: utah ? photo : 3 }}>
            <Portrait size={photo} square={!utah} />
          </View>
          <View style={{ gap: small ? 1 : 4, flex: 1 }}>
            <Txt style={[type(small ? 17 : 23, small ? 19 : 28, 700, navy), { letterSpacing: -0.5 }]}>{cardholder('license', person)}</Txt>
            {details === 'full' ? (
              <>
                <Txt style={value}><Txt style={label}>No.  </Txt>{number}</Txt>
                <Txt style={value}><Txt style={label}>DOB  </Txt>{person.born}</Txt>
                <Txt style={value}><Txt style={label}>Valid until  </Txt>{expires}</Txt>
              </>
            ) : (
              <>
                <Txt style={[type(small ? 17 : 21, small ? 21 : 26, 700, utah ? '#075E41' : '#034634')]}>{details === 'age' ? '21 or older' : `Class ${category}`}</Txt>
                <Txt style={label}>{details === 'age' ? 'Age and photo' : 'Licensed to drive'}</Txt>
              </>
            )}
          </View>
        </View>
        {details === 'full' ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Txt style={[value, { fontSize: small ? 11 : 13, flex: 1 }]}>{person.identity.idAddress}</Txt>
            {small ? null : <Txt style={value}><Txt style={label}>Class </Txt>{category}</Txt>}
          </View>
        ) : null}
      </View>
      <LinearGradient colors={utah ? ['#13254F', '#0062A1'] : california ? ['#12305C', '#1F5C93'] : ['#082943', '#145254']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ height: small ? 19 : 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: unit * 0.045 }}>
        <Txt style={[type(small ? 11 : 12.5, 16, 600, '#FFFFFF'), { letterSpacing: 0.22 }]}>{utah || !small ? agency : california ? 'California DMV' : 'N.C. Division of Motor Vehicles'}</Txt>
        {small && details === 'full' ? <Txt style={type(11, 13, 700, '#FFFFFF')}>Class {category}</Txt> : null}
      </LinearGradient>
    </View>
  );
}
