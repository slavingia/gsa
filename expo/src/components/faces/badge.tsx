import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { usePersona } from '../../store';
import { type } from '../../theme';
import { Mark, Portrait, PrintedMark } from '../marks';
import { Txt } from '../ui';
import { TUCK, type Print } from './geometry';
import { stock } from './stock';
import { Surface } from './surface';

const ink = '#16253C';
const navy = stock.veteran.base;

function ContactPad({ width }: { width: number }) {
  return (
    <View aria-hidden style={{ width, height: width * 0.78, backgroundColor: '#D9B476', overflow: 'hidden', borderRadius: width * 0.16 }}>
      <Surface colors={['#BC964C', '#FAE2A6', '#D2AD65', '#FFF2C6', '#B99149']} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 64 50">
        <Rect x={1} y={1} width={62} height={48} rx={9} fill="none" stroke="#785625" strokeWidth={1.3} />
        <Path d="M4 4L20 16V34L4 46M60 4L44 16V34L60 46M0 16H20M0 34H20M64 16H44M64 34H44M25 0V12H39V0M25 50V38H39V50" stroke="#765128" fill="none" strokeWidth={1.3} />
      </Svg>
    </View>
  );
}

export function BadgeFace({ frame: { unit, height }, design, pocket }: Print) {
  const army = design === 'cac';
  const person = usePersona();
  const band = army ? stock.cac.base : stock.employee.base;
  const header = pocket ? pocket + TUCK : unit * 0.16;
  const width = pocket ? unit * (height - header) / (height - unit * 0.16) : unit;
  const small = width < 270;
  // A civilian's badge carries the seal of the department that issued it: the Treasury's, for someone at the IRS.
  // Its seal is one colour: white on the band of a tucked card, and the card's own ink on its pale body.
  const mark = army ? <Mark name="army" size={pocket ? 32 : width * 0.105} /> : <PrintedMark name="treasury" width={pocket ? 34 : width * 0.118} tint={pocket ? undefined : ink} />;
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={army ? ['#F9FCF7', '#EDF2EC', '#E0DDD1'] : ['#FBFCFF', '#DFEAF2', '#ECF3F8']} line={army ? '#9E9A72' : '#73A1AE'} />
      <View style={{ height: header, paddingBottom: pocket ? TUCK : 0, paddingHorizontal: pocket ? 16 : unit * 0.046, alignItems: 'center', gap: 9, flexDirection: 'row', backgroundColor: band }}>
        {pocket ? mark : null}
        <Txt style={[type(pocket ? 15.5 : small ? 12.5 : 15, pocket ? 21 : 19, 700, '#FFFFFF'), { flex: 1 }]}>{pocket ? (army ? 'Common Access Card' : 'Federal employee') : army ? 'U.S. Armed Forces' : 'United States'}</Txt>
        {pocket ? <Txt style={type(12.5, 17, 600, '#FFFFFF')}>{army ? 'U.S. Army' : 'Treasury'}</Txt> : null}
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: unit * 0.048, gap: width * 0.04 }}>
        <Portrait square size={width * 0.25} />
        <View style={{ flex: 1, gap: small ? 3 : 7 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {pocket ? null : mark}
            <View>
              <Txt style={type(small ? 11 : 13, small ? 14 : 17, 700, ink)}>{army ? 'Active duty' : 'Employee'}</Txt>
              <Txt style={type(small ? 11.5 : 14, small ? 14 : 18, 600, ink)}>{army ? 'U.S. Army' : 'Treasury'}</Txt>
            </View>
          </View>
          <View style={{ gap: 1 }}>
            <Txt style={[type(small ? 12.5 : 15, small ? 16 : 19, 800, ink), { textTransform: 'uppercase', letterSpacing: -0.2 }]}>{person.name.split(' ').reverse().join(', ')}</Txt>
            <Txt style={type(small ? 11 : 12.5, small ? 14 : 17, 600, ink)}>Expires {army ? '2028AUG31' : '2029SEP30'}</Txt>
          </View>
        </View>
        <View style={{ alignItems: 'center', gap: width * 0.04 }}>
          <ContactPad width={width * 0.17} />
          <PrintedMark name="flag" width={width * 0.15} height={width * 0.085} />
        </View>
      </View>
    </View>
  );
}

export function VeteranFace({ frame: { unit, height }, pocket }: Print) {
  const person = usePersona();
  const header = pocket ? pocket + TUCK : unit * 0.16;
  const width = pocket ? unit * (height - header) / (height - unit * 0.16) : unit;
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={['#FFFFFF', '#EBF1FA', '#CEDDEE']} line="#82A4C6">
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 350 221" preserveAspectRatio="none">
          <Path d="M190 174Q239 128 267 124Q304 119 355 67V98Q316 137 267 134T190 174 M214 183Q246 144 282 143T355 105V127Q313 160 292 155T214 183" fill="#BD2338" opacity={0.12} />
        </Svg>
      </Surface>
      <View style={{ height: header, paddingBottom: pocket ? TUCK - 3 : 0, backgroundColor: navy, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 9, borderBottomWidth: 3, borderColor: '#BF2B3F' }}>
        <PrintedMark name="va" width={Math.min((pocket ?? header) - 10, 34)} />
        <Txt style={[type(16, 20, 800, '#FFFFFF'), { flex: 1 }]}>Veteran</Txt>
        <Txt style={type(width < 317 ? 11.5 : 12.5, 17, 600, '#FFFFFF')}>Veterans Affairs</Txt>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: unit * 0.048, alignItems: 'center', gap: width * 0.05 }}>
        <Portrait square size={width * 0.251} />
        <View style={{ flex: 1, gap: width * 0.017 }}>
          <PrintedMark name="flag" width={width * 0.126} height={width * 0.067} />
          <Txt style={type(width < 287 ? 12 : 14, 18, 700, navy)}>Veteran ID Card</Txt>
          <Txt style={[type(width < 287 ? 17 : 22, width < 287 ? 21 : 26, 800, ink), { letterSpacing: -0.5 }]}>{person.name}</Txt>
        </View>
      </View>
      <View style={{ backgroundColor: navy, paddingHorizontal: 15, height: unit * 0.092, justifyContent: 'center' }}>
        <Txt style={type(unit < 287 ? 11 : 12.5, 16, 600, '#FFFFFF')}>U.S. Department of Veterans Affairs</Txt>
      </View>
    </View>
  );
}
