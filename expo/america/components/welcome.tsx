import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShort } from '../../src/frame';
import { look, NAVY, title } from '../../src/look';
import { continueWithLogin, useFeature, usePersona } from '../../src/store';
import { type } from '../../src/theme';
import { FocusRegion } from '../../src/components/focus';
import { Avatar } from '../../src/components/glass';
import { Mark, PrintedMark, type Emblem } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Txt } from '../../src/components/ui';
import { AmericaName, Flag } from '../../src/components/america/mark';

const AGENCIES: Emblem[] = ['ssa', 'va', 'irs', 'state'];

/**
 * America before anyone has signed in. It has one way in, and that is Login. The page follows America.gov's: the
 * flag and the name in the corner, a greeting, one navy button. Once someone is in, the name is not printed again.
 */
export function Welcome() {
  const person = usePersona();
  const insets = useSafeAreaInsets();
  const short = useShort();
  const l = look();
  const america = useFeature('americaFont');
  const top = Math.max(insets.top, 10) + 30;
  return (
    <FocusRegion title="America">
      <View style={{ flex: 1, backgroundColor: l.page }}>
        {/* A pale sky behind the top of the page, where America.gov has a photograph of one. */}
        <LinearGradient colors={['#DDE8F6', '#EEF1F1', l.page]} locations={[0, 0.55, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '46%' }} />
        <View style={{ position: 'absolute', zIndex: 1, top, left: 20, right: 20, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <Flag width={30} />
            <AmericaName size={20} />
          </View>
          <Avatar initials={person.initials} onPress={() => router.push('/account')} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 28, paddingTop: 44, gap: short ? 26 : 34 }}>
          <View style={{ gap: 12 }}>
            <Txt accessibilityRole="header" aria-level={1} style={[title(short ? 42 : 47, short ? 50 : 56, america, l.title), { textAlign: 'center' }]}>Hello, America</Txt>
            <Txt style={[type(18, 26, 400, l.text), { textAlign: 'center' }]}>Messages, benefits and forms from every agency, in one place.</Txt>
          </View>
          <View style={{ gap: 12 }}>
            <Tap accessibilityRole="button" accessibilityLabel="Continue with Login.gov" onPress={continueWithLogin} scale={0.985} highlight="#FFFFFF22"
              style={{ height: 58, borderRadius: 29, backgroundColor: NAVY, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden', boxShadow: '0px 1px 2px rgba(0,38,100,0.20), 0px 10px 24px rgba(0,38,100,0.20)' }}>
              <Txt style={type(18, 24, 600, '#FFFFFF')}>Continue with</Txt>
              <PrintedMark name="white" width={118} height={17} />
            </Tap>
            <Txt style={[type(14, 20, 400, l.quiet), { textAlign: 'center' }]}>Login checks who you are once.</Txt>
          </View>
          <View accessible accessibilityRole="image" accessibilityLabel="Social Security, Veterans Affairs, the IRS and the State Department" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
            {AGENCIES.map((name) => <Mark key={name} name={name} size={46} />)}
          </View>
        </View>
      </View>
    </FocusRegion>
  );
}
