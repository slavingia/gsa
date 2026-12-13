import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PERSONAS } from '../data';
import { type } from '../theme';
import { Mark, Portrait } from './marks';
import { Txt } from './ui';

const ID1 = { width: 85.60, height: 53.98, radius: 3.18 };

export type DocumentFace = 'utah';
export type Details = 'age' | 'driving' | 'full';

export function geometry(design: DocumentFace, available: number, maxHeight?: number) {
  const shape = ID1;
  const scale = Math.min(available / shape.width, maxHeight ? maxHeight / shape.height : Infinity);
  return { width: shape.width * scale, height: shape.height * scale, radius: shape.radius * scale };
}

const lines = Array.from({ length: 34 }, (_, i) => {
  const y = 48 + i * 5.7;
  return `M-2 ${y}q68 ${i - 47} 167 1T357 ${y - 25}`;
}).join('');
const arcs = Array.from({ length: 24 }, (_, i) => `M${179 + 6 * i} 225q15 -118 ${186 - 5 * i} -93`).join('');

function UtahStock() {
  return (
    <>
      <LinearGradient colors={['#EDF5F7', '#CEE3EE', '#D9E6F2', '#BCD5E5']} start={{ x: 0.16, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg aria-hidden width="100%" height="100%" viewBox="0 0 350 221" style={StyleSheet.absoluteFill}>
        <Path d="M-2 92L21 70 32 75 70 47 111 84 136 74 164 91 203 76 241 86 289 54 306 67 325 46 352 63V108H-2Z" fill="#649BB6" opacity={0.12} />
        <Path d="M248 84L289 54 306 67 325 46 352 63 327 58 321 64 317 62 306 78 291 63 281 73 279 68Z" fill="white" opacity={0.68} />
        <Path d={lines} stroke="#3B7B9A" strokeWidth={0.6} strokeOpacity={0.17} fill="none" />
        <Path d={arcs} stroke="#FFFFFF" strokeWidth={0.9} strokeOpacity={0.62} fill="none" />
      </Svg>
      <LinearGradient colors={['#FFFFFF55', '#FFFFFF00', '#FFFFFF44', '#FFFFFF00']} locations={[0, 0.32, 0.48, 0.7]} start={{ x: 0.05, y: 0 }} end={{ x: 1, y: 0.42 }} style={StyleSheet.absoluteFill} />
    </>
  );
}

const blue = '#0D375E';
const navy = '#122C4C';

export function DocumentPrint({ width, details = 'full', pocket }: { width: number; details?: Details; pocket?: number }) {
  const person = PERSONAS.jordan;
  const { number, expires, agency } = person.license;
  const small = width < 290;
  const scale = width / 350;
  const photo = Math.round(91 * scale);
  const header = pocket || (small ? 30 : 48);
  const label = type(small ? 11 : 12, small ? 14 : 16, 600, blue);
  const value = type(small ? 12 : 14, small ? 16 : 18, 600, navy);
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <UtahStock />
      <View style={{ height: header, gap: 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: width * 0.04 }}>
        <Mark name="utah" size={Math.min(34, header - 7)} />
        <Txt style={[type(small ? 15 : 18, 22, 800, '#181E4A'), { letterSpacing: 1.3 }]}>UTAH</Txt>
        <Txt style={[type(small ? 12.5 : 15, 19, 600, navy), { flex: 1, textAlign: 'right' }]}>Driver’s license</Txt>
      </View>
      <View style={{ position: 'absolute', right: width * 0.035, bottom: width * 0.095 }}>
        <Portrait size={width * 0.168} ghost />
      </View>
      <View style={{ flex: 1, paddingHorizontal: width * 0.048, justifyContent: 'space-evenly', paddingBottom: small ? 4 : 9 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 10 : 15 }}>
          <View style={{ padding: 1.5, backgroundColor: '#F7FCFF', borderRadius: photo }}>
            <Portrait size={photo} />
          </View>
          <View style={{ gap: small ? 1 : 4, flex: 1 }}>
            <Txt style={[type(small ? 17 : 23, small ? 19 : 28, 700, navy), { letterSpacing: -0.5 }]}>{person.name}</Txt>
            {details === 'full' ? (
              <>
                <Txt style={value}><Txt style={label}>No.  </Txt>{number}</Txt>
                <Txt style={value}><Txt style={label}>DOB  </Txt>{person.born}</Txt>
                <Txt style={value}><Txt style={label}>Valid until  </Txt>{expires}</Txt>
              </>
            ) : (
              <>
                <Txt style={[type(small ? 17 : 21, small ? 21 : 26, 700, '#075E41')]}>{details === 'age' ? '21 or older' : 'Class D'}</Txt>
                <Txt style={label}>{details === 'age' ? 'Age and photo' : 'Licensed to drive'}</Txt>
              </>
            )}
          </View>
        </View>
        {details === 'full' ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Txt style={[value, { fontSize: small ? 11 : 13, flex: 1 }]}>{person.identity.idAddress}</Txt>
            <Txt style={value}><Txt style={label}>Class </Txt>D</Txt>
          </View>
        ) : null}
      </View>
      <LinearGradient colors={['#13254F', '#0062A1']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ height: small ? 19 : 27, justifyContent: 'center', paddingHorizontal: width * 0.045 }}>
        <Txt style={[type(small ? 11 : 12.5, 16, 600, '#FFFFFF'), { letterSpacing: 0.22 }]}>{agency}</Txt>
      </LinearGradient>
    </View>
  );
}
