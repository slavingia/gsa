import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { usePersona } from '../../store';
import { type } from '../../theme';
import { PrintedMark } from '../marks';
import { Stamp } from '../stamp';
import { Txt } from '../ui';
import { TUCK, type Print } from './geometry';
import { stock } from './stock';
import { Surface } from './surface';

const trees = Array.from({ length: 39 }, (_, i) => {
  const h = 9 + ((i * 47) % 21);
  return `M${i * 9} ${155 + 14 * Math.sin(i / 5)}l8 -${h} 8 ${h}Z`;
}).join('');

const NONE = { kind: 'Annual Pass', short: 'Annual', thru: '12 / 2027', why: '', proof: '', from: '' };

export function ParksFace({ frame: { unit: width }, pocket, stamp, delay = 0, quiet, details }: Print) {
  const { pass = NONE, name } = usePersona();
  const annual = pass.short === 'Annual';
  const header = pocket ? pocket + TUCK : width * 0.153;
  const small = width < 288;
  const dark = stock.parks.base;
  const seal = width * 0.14;
  const full = details !== 'valid';
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={annual ? ['#6EADC4', '#E5DDAC', '#F3CE99'] : ['#3A7EB4', '#C4E6F7', '#FFFFFF']}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 350 220" preserveAspectRatio="xMidYMid slice">
          <Circle cx={268} cy={88} r={25} fill={annual ? '#FFDB93' : '#FFFBDF'} />
          <Path d="M-5 134L34 98 74 119 84 108 107 125 137 93 149 104 175 88 204 116 249 97 282 121 326 88 356 95V184H-5Z" fill={annual ? '#7D8C68' : '#6B89AB'} />
          <Path d="M-4 135L52 111 73 122 135 63 191 108 219 98 251 129 281 121 312 136 352 112V184H-4Z" fill={annual ? '#446551' : '#365781'} />
          <Path d="M86 111L135 63 191 108 150 88 165 108 134 84 126 97 113 93Z" fill={annual ? '#C4B789' : '#F9FDFF'} />
          <Path d="M0 142Q83 119 157 147Q247 174 354 120V200H0Z" fill={annual ? '#253D36' : '#223D60'} />
          <Path d={trees} fill="#132F35" />
          <Path d="M0 126Q77 156 133 139T350 121V210H0Z" fill="#142E36" />
        </Svg>
      </Surface>
      <View style={{ height: header, paddingBottom: pocket ? TUCK : 0, backgroundColor: dark, flexDirection: 'row', alignItems: 'center', paddingHorizontal: pocket ? 16 : width * 0.043, gap: 10 }}>
        <PrintedMark name="parks" width={Math.min(31, (pocket ?? header) * 0.62)} height={(pocket ?? header) - 6} />
        <Txt style={[type(small ? 13 : 16, 19, 800, '#FFFFFF'), { flex: 1 }]}>{pocket ? 'National parks pass' : 'AMERICA THE BEAUTIFUL'}</Txt>
        {pocket ? <Txt style={type(12, 18, 600, '#FFFFFF')}>NPS</Txt> : null}
      </View>
      <View style={{ flex: 1, padding: width * 0.038, alignItems: 'flex-end', justifyContent: 'center' }}>
        {stamp ? <Stamp size={seal} quiet={quiet} fill="#FFFFFF" check={dark} delay={delay + 430} /> : <PrintedMark name="flag" width={seal} height={seal * 0.54} />}
      </View>
      <View style={{ backgroundColor: '#102D35', height: width * 0.2, justifyContent: 'center', paddingHorizontal: width * 0.046, gap: 4 }}>
        <Txt style={type(small ? 13 : 16, small ? 16 : 20, 700, '#FFFFFF')}>{full ? pass.kind : 'Valid pass'}</Txt>
        <Txt style={type(small ? 11.5 : 13.5, small ? 14 : 18, 500, '#E6F6F1')}>{full ? `${name} · ${annual ? 'Valid thru ' + pass.thru : 'Lifetime'}` : 'National Park Service'}</Txt>
      </View>
    </View>
  );
}
