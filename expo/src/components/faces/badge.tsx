import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { usePersona } from '../../store';
import { type } from '../../theme';
import { Mark, Portrait, PrintedMark } from '../marks';
import { Txt } from '../ui';
import type { Print } from './geometry';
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

export function BadgeFace({ frame: { width }, design, pocket }: Print) {
  const army = design === 'cac';
  const person = usePersona();
  const affiliation = army ? 'Active duty' : 'Employee';
  const agency = army ? 'U.S. Army' : 'IRS';
  const expiry = army ? '2028AUG31' : '2029SEP30';
  const band = army ? stock.cac.base : stock.employee.base;
  const small = width < 165;
  const header = pocket ?? width * 0.2;
  const mark = <Mark name={army ? 'army' : 'irs'} size={pocket ? 32 : width * 0.24} />;
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={army ? ['#F9FCF7', '#EDF2EC', '#E0DDD1'] : ['#FBFCFF', '#DFEAF2', '#ECF3F8']} line={army ? '#9E9A72' : '#73A1AE'} />
      <View style={{ height: header, paddingHorizontal: width * 0.046, alignItems: 'center', gap: 9, flexDirection: 'row', backgroundColor: band }}>
        {pocket ? mark : null}
        <Txt style={[type(pocket ? (width < 300 ? 14 : 15.5) : small ? 11.5 : 14, pocket ? 21 : 17, 700, '#FFFFFF'), { flex: 1 }]}>{pocket ? (army ? 'Common Access Card' : 'Federal employee') : army ? 'U.S. Armed Forces' : 'United States'}</Txt>
        {pocket ? <Txt style={type(12.5, 17, 600, '#FFFFFF')}>{agency}</Txt> : null}
      </View>
      <View style={{ flex: 1, justifyContent: 'space-evenly', paddingHorizontal: width * 0.044 }}>
        <View style={{ flexDirection: 'row', gap: width * 0.032, alignItems: 'center' }}>
          <Portrait square size={pocket ? 86 : width * (small ? 0.38 : 0.4)} />
          <View style={{ flex: 1, gap: small ? 3 : 5 }}>
            {pocket ? null : mark}
            <Txt style={type(small ? 11 : 13, small ? 14 : 17, 700, ink)}>{army && width < 138 ? 'Active' : affiliation}</Txt>
            <Txt style={type(small ? 11.5 : 15, small ? 14 : 18, 600, ink)}>{army && width < 138 ? 'Army' : agency}</Txt>
            {pocket ? (
              <>
                <Txt style={type(17, 21, 800, ink)}>{person.name}</Txt>
                <Txt style={type(13, 18, 600, ink)}>Expires {expiry}</Txt>
              </>
            ) : null}
          </View>
        </View>
        {pocket ? null : (
          <View style={{ gap: 3 }}>
            <Txt style={[type(small ? 11.5 : 15.5, small ? 16 : 19, 800, ink), { textTransform: 'uppercase' }]}>{person.name.split(' ').reverse().join(', ')}</Txt>
            <Txt style={type(small ? 11 : 12, small ? 14 : 16, 600, ink)}>{small ? 'EXP' : 'Expires'} {expiry}</Txt>
          </View>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }}>
          <ContactPad width={pocket ? 47 : width * 0.31} />
          <PrintedMark name="flag" width={pocket ? 43 : width * 0.25} height={pocket ? 35 : width * 0.25} />
        </View>
      </View>
    </View>
  );
}

export function VeteranFace({ frame: { width }, pocket }: Print) {
  const person = usePersona();
  const header = pocket || width * 0.16;
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={['#FFFFFF', '#EBF1FA', '#CEDDEE']} line="#82A4C6">
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 350 221">
          <Path d="M190 174Q239 128 267 124Q304 119 355 67V98Q316 137 267 134T190 174 M214 183Q246 144 282 143T355 105V127Q313 160 292 155T214 183" fill="#BD2338" opacity={0.12} />
        </Svg>
      </Surface>
      <View style={{ height: header, backgroundColor: navy, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 9, borderBottomWidth: 3, borderColor: '#BF2B3F' }}>
        <PrintedMark name="va" width={Math.min(header - 10, 36)} />
        <Txt style={[type(16, 20, 800, '#FFFFFF'), { flex: 1 }]}>Veteran</Txt>
        <Txt style={type(width < 317 ? 11.5 : 12.5, 17, 600, '#FFFFFF')}>Veterans Affairs</Txt>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: width * 0.048, alignItems: 'center', gap: width * 0.05 }}>
        <Portrait square size={width * 0.251} />
        <View style={{ flex: 1, gap: width * 0.017 }}>
          <PrintedMark name="flag" width={width * 0.126} height={width * 0.067} />
          <Txt style={type(width < 287 ? 12 : 14, 18, 700, navy)}>Veteran ID Card</Txt>
          <Txt style={[type(width < 287 ? 17 : 22, width < 287 ? 21 : 26, 800, ink), { letterSpacing: -0.5 }]}>{person.name}</Txt>
        </View>
      </View>
      <View style={{ backgroundColor: navy, paddingHorizontal: 15, height: width * 0.092, justifyContent: 'center' }}>
        <Txt style={type(width < 287 ? 11 : 12.5, 16, 600, '#FFFFFF')}>U.S. Department of Veterans Affairs</Txt>
      </View>
    </View>
  );
}
