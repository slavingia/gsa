import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { continueWithLogin, usePersona } from '../../src/store';
import { onDenim, type } from '../../src/theme';
import { FocusRegion } from '../../src/components/focus';
import { Avatar } from '../../src/components/glass';
import { Mark, PrintedMark, type Emblem } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { DENIM } from '../../src/components/screen';
import { Texture } from '../../src/components/texture';
import { Txt } from '../../src/components/ui';
import { AmericaName, AmericaTile } from '../../src/components/america/mark';

const AGENCIES: Emblem[] = ['ssa', 'va', 'irs', 'state'];

/** America before anyone has signed in. It has one way in, and that is Login. */
export function Welcome() {
  const person = usePersona();
  const insets = useSafeAreaInsets();
  return (
    <FocusRegion title="America">
      <Texture source={DENIM} style={{ flex: 1 }}>
        <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.54)']} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'absolute', zIndex: 1, top: Math.max(insets.top, 10) + 30, right: 20 }}>
          <Avatar initials={person.initials} onPress={() => router.push('/account')} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 30 }}>
          <View accessible accessibilityRole="header" aria-level={1} accessibilityLabel="America" style={{ alignItems: 'center', gap: 16 }}>
            <AmericaTile size={84} />
            <AmericaName size={42} />
          </View>
          <Txt style={[type(18, 26, 500, '#E4EBF8'), onDenim, { textAlign: 'center' }]}>Messages, benefits and forms from every agency, in one place.</Txt>
          <View style={{ gap: 12 }}>
            <Tap accessibilityRole="button" accessibilityLabel="Continue with Login.gov" onPress={continueWithLogin} scale={0.985} highlight="#00000030"
              style={{ height: 56, borderRadius: 14, backgroundColor: '#0A6FC2', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' }}>
              <Txt style={type(18, 24, 700, '#FFFFFF')}>Continue with</Txt>
              <PrintedMark name="white" width={118} height={17} />
            </Tap>
            <Txt style={[type(14, 20, 400, 'rgba(255,255,255,0.82)'), { textAlign: 'center' }]}>Login checks who you are once.</Txt>
          </View>
          <View accessible accessibilityRole="image" accessibilityLabel="Social Security, Veterans Affairs, the IRS and the State Department" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
            {AGENCIES.map((name) => <Mark key={name} name={name} size={46} />)}
          </View>
        </View>
      </Texture>
    </FocusRegion>
  );
}
