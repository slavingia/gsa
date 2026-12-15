import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { usePersona } from '../../store';
import { type } from '../../theme';
import { Portrait, PrintedMark } from '../marks';
import { Txt } from '../ui';
import { TUCK, type Print } from './geometry';
import { stock } from './stock';
import { Surface } from './surface';

const waves = Array.from({ length: 11 }, (_, i) => `M-5 ${206 + i * 4} Q63 ${177 + i * 4} 149 ${210 + i * 4} T355 ${189 + i * 4}`).join('');
const navy = stock.passport.base;

const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function passportDate(birth: string) {
  const [month, day, year] = birth.split('/');
  return [day, months[Number(month) - 1], year].join(' ');
}

export function PassportFace({ frame: { unit, height }, pocket, details = 'full' }: Print) {
  const person = usePersona();
  const full = details === 'full';
  const header = pocket ? pocket + TUCK : unit * 0.145;
  const width = Math.min(full ? 290 : unit, pocket ? unit * (height - header) / (height - unit * 0.145) : unit);
  const small = full || width < 300;
  const scale = width / 350;
  const citizen = details === 'citizenship';
  const label = type(small ? 10.5 : 12, small ? 13 : 15, 600, '#0A304F');
  const value = type(small ? 12.5 : 15, small ? 15 : 18, 700, '#132034');
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={['#F5EEDD', '#EEF2F1', '#BDD7E0']} line="#799BB1">
        <View style={{ position: 'absolute', right: -width * 0.04, top: width * 0.19, opacity: 0.09 }}>
          <PrintedMark name="state" width={width * 0.4} />
        </View>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 350 246" preserveAspectRatio="none">
          <Path d={waves} stroke="#B2534F" strokeOpacity={0.21} fill="none" />
          <Path d="M0 232L53 207 72 216 95 193 107 202 122 189 181 219 220 205 241 211 277 182 308 199 350 191V247H0Z" fill="#355E86" opacity={0.14} />
        </Svg>
      </Surface>
      <View style={{ backgroundColor: navy, height: header, paddingBottom: pocket ? TUCK : 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: pocket ? 16 : unit * 0.044, borderTopWidth: 3, borderColor: '#415572' }}>
        <PrintedMark name="state" width={Math.min(33, (pocket ?? header) - 9)} />
        <Txt style={[type(small && !pocket ? 13 : 16, 20, 700, '#FFEDBE'), { flex: 1 }]}>U.S. Passport</Txt>
        <PrintedMark name="flag" width={pocket ? 45 : 45 * scale} height={pocket ? 26 : 26 * scale} />
      </View>
      <View style={{ paddingHorizontal: unit * 0.044, flex: 1, justifyContent: 'space-evenly', paddingBottom: width * 0.043 }}>
        <Txt style={[type(small ? 12 : 15, small ? 16 : 20, 800, navy), { letterSpacing: scale * 1.1 }]}>UNITED STATES OF AMERICA</Txt>
        <View style={{ flexDirection: 'row', gap: 13 * scale, alignItems: 'center' }}>
          <View style={{ borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 3 }}>
            <Portrait size={width * 0.261} square />
          </View>
          <View style={{ flex: 1, gap: 3 * scale }}>
            {citizen ? (
              <>
                <Txt style={label}>Nationality</Txt>
                <Txt style={[value, { fontSize: small ? 17 : 23, lineHeight: small ? 21 : 28 }]}>U.S. citizen</Txt>
                <Txt style={label}>Citizenship and photo</Txt>
              </>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 * scale }}>
                <View style={{ flex: 1.2, gap: 3 * scale }}>
                  <View>
                    <Txt style={label}>Surname / Given names</Txt>
                    <Txt style={[value, { textTransform: 'uppercase', fontSize: small ? 13 : 17 }]}>{person.name.split(' ').reverse().join(', ')}</Txt>
                  </View>
                  <View>
                    <Txt style={label}>Date of birth</Txt>
                    <Txt style={value}>{passportDate(person.born)}</Txt>
                  </View>
                  {full ? (
                    <View>
                      <Txt style={label}>Type</Txt>
                      <Txt style={value}>P</Txt>
                    </View>
                  ) : null}
                </View>
                {full ? (
                  <View style={{ flex: 1, gap: 3 * scale }}>
                    {Object.entries({ 'Passport No.': person.passport.number, 'Date of expiration': person.passport.expires, Nationality: 'USA' }).map(([key, val]) => (
                      <View key={key}>
                        <Txt style={label}>{key}</Txt>
                        <Txt style={value}>{val}</Txt>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}
