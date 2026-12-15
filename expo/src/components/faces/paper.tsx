import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { type } from '../../theme';
import { PrintedMark } from '../marks';
import { Txt } from '../ui';
import type { Print } from './geometry';
import { Surface } from './surface';

const border = Array.from({ length: 19 }, (_, i) => `M13 ${12 + 9.9 * i}q-5 6 2 9t-2 7M337 ${12 + 9.9 * i}q5 6 -2 9t2 7`).join('');

export function PaperFace({ child, frame: { unit: width } }: Print) {
  const scale = width / 350;
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Surface colors={['#E8EEEE', '#FBF7E8', '#D9E8EB']} line="#93B8BF" paper>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 350 215" preserveAspectRatio="none">
          <Rect x={6} y={5} width={338} height={203} fill="none" stroke="#345980" strokeWidth={1.7} />
          <Rect x={18} y={11} width={314} height={192} fill="none" stroke="#557E99" strokeWidth={1.3} />
          <Path d="M8 7H342V48Q169 27 8 48Z" fill="#22436F" />
          <Path d="M8 48Q169 27 342 48" fill="none" stroke="#577997" strokeWidth={4} />
          <Path d={border} fill="none" stroke="#325486" opacity={0.74} />
          <Path d="M52 173H298" stroke="#3C6094" strokeWidth={1.3} />
        </Svg>
      </Surface>
      <View style={{ height: width * 0.13, justifyContent: 'center' }}>
        <Txt style={{ fontFamily: 'serif', fontSize: 18 * scale, fontWeight: 'bold', letterSpacing: 2, color: '#FFFFFF' }}>SOCIAL SECURITY</Txt>
      </View>
      <View style={{ flex: 1, justifyContent: 'space-evenly', alignItems: 'center', paddingBottom: 8 * scale }}>
        <PrintedMark name="ssa" width={39 * scale} />
        <Txt style={type(13 * scale, 17 * scale, 600, '#183B60')}>This number has been established for</Txt>
        <Txt style={[type(21 * scale, 25 * scale, 700, '#142C46'), { letterSpacing: 1.2, textTransform: 'uppercase' }]}>{child}</Txt>
        <View style={{ height: width * 0.048 }} />
        <Txt style={[type(12 * scale, 15 * scale, 600, '#19436C'), { letterSpacing: 1.7 }]}>SIGNATURE</Txt>
      </View>
    </View>
  );
}
