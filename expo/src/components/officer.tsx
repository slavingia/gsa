import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import type { Showing } from '../store';
import { C, type } from '../theme';
import { Stamp } from './cards';
import { Button } from './glass';
import { Mark, Portrait } from './marks';
import { Screen } from './screen';
import { Intro, Note, Sheet, Txt } from './ui';

export function Contactless({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} aria-hidden viewBox="0 0 180 180">
      <Circle cx={90} cy={90} r={87} fill="#EAF4FC" />
      <G transform="rotate(14 127 98)">
        <Rect x={105} y={55} width={49} height={97} rx={9} fill={C.navy} />
        <Rect x={109} y={60} width={41} height={86} rx={6} fill="#FFFFFF" />
        <Rect x={116} y={81} width={27} height={18} rx={3} fill={C.blue} />
        <Path d="M123 66H136M118 106H140M121 112H137" stroke={C.navy} strokeWidth={2.5} strokeLinecap="round" />
      </G>
      <Path d="M32 67L58 79V125L32 138Z" fill="#63758D" />
      <Path d="M22 76L32 67V138L22 129Z" fill="#14213D" />
      <Path d="M61 86Q72 100 61 114M71 80Q88 100 71 120M81 74Q104 100 81 126" stroke={C.blue} strokeWidth={5} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function Officer({ showing, left }: { showing: Showing; left: number }) {
  const short = useShort();
  return (
    <Screen
      title="Officer’s reader"
      nav="back"
      lead="This is a proposed checkpoint screen."
      actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Intro>Sample TSA view after {showing.checkpoint === 'QR' ? 'a QR scan' : 'a contactless tap'}.</Intro>
      <Sheet mt={short ? 10 : 18}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16, gap: 12, backgroundColor: '#003B62' }}>
          <Mark name="tsa" size={42} />
          <View style={{ flex: 1 }}>
            <Txt style={type(16, 21, 700, '#FFFFFF')}>TSA · Identity check</Txt>
            <Txt style={type(13, 18, 500, '#D4EBF8')}>Login.gov attestation</Txt>
          </View>
          <Txt style={[type(14, 19, 600, '#FFFFFF'), { fontVariant: ['tabular-nums'] }]}>{left ? `${left}s left` : 'Expired'}</Txt>
        </View>
        {left ? (
          <View style={{ paddingHorizontal: 18, paddingVertical: short ? 12 : 20, gap: short ? 11 : 15 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Stamp size={42} fill={C.green} check="#FFFFFF" />
              <View style={{ flex: 1 }}>
                <Txt style={type(19, 24, 700, C.green)}>Identity confirmed</Txt>
                <Txt style={type(14, 19, 500, C.ink2)}>Compare the traveler to the photo.</Txt>
              </View>
            </View>
            <View style={{ paddingVertical: short ? 12 : 18, flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.hair }}>
              <Portrait size={short ? 86 : 108} />
              <View style={{ flex: 1, gap: 8 }}>
                {showing.facts.map(([label, value]) => (
                  <View key={label}>
                    <Txt style={type(13, 18, 500, C.ink2)}>{label}</Txt>
                    <Txt style={type(18, 23, 700)}>{value}</Txt>
                  </View>
                ))}
              </View>
            </View>
            <Txt style={type(15, 20, 600)}>This reader keeps no data or photo.</Txt>
          </View>
        ) : (
          <View accessibilityLiveRegion="polite" style={{ padding: 18, gap: 6 }}>
            <Txt style={type(19, 24, 700, C.red)}>Check expired</Txt>
            <Txt style={type(15, 20, 500)}>The reader cleared the details. Ask the traveler to share again.</Txt>
          </View>
        )}
      </Sheet>
      {left ? <Note>Not sent: {showing.kept}. Only the wallet logs the showing.</Note> : null}
    </Screen>
  );
}
