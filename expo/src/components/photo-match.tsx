import { View } from 'react-native';

import { useShort } from '../frame';
import { C, type } from '../theme';
import { Stamp } from './cards';
import { Portrait } from './marks';
import { Sheet, Txt } from './ui';

export function PhotoMatch({ source, matched }: { source: 'License photo' | 'Passport photo'; matched: boolean }) {
  const short = useShort();
  const size = short ? 86 : 116;
  return (
    <Sheet mt={short ? 10 : 18} style={{ flexDirection: 'row', justifyContent: 'center', gap: 30, paddingVertical: short ? 12 : 18 }}>
      {[source, 'Sample selfie'].map((label, i) => (
        <View key={label} style={{ alignItems: 'center', gap: 6 }}>
          <Portrait size={size} selfie={i === 1} />
          <Txt style={type(14, 18, 600)}>{label}</Txt>
        </View>
      ))}
      {matched ? <View style={{ position: 'absolute', top: size / 2 - 7, alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 30, padding: 2 }}><Stamp size={46} fill={C.green} check="#FFFFFF" quiet /></View> : null}
    </Sheet>
  );
}
