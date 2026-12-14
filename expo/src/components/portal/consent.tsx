import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { feel, timeline } from '../../feel';
import { useShort } from '../../frame';
import { closeFlow } from '../../navigation';
import { usePersona } from '../../store';
import { type } from '../../theme';
import { Mark, Portrait } from '../marks';
import { Tap } from '../motion';
import { Icon, Txt } from '../ui';
import { Link, linkTarget, Page } from './page';

const navy = '#181B3F';

export function Consent({ onApproved }: { onApproved: () => void }) {
  const { name, born, license } = usePersona();
  const short = useShort();
  const [shared, setShared] = useState(false);
  useEffect(() => {
    if (shared) return timeline([[400, () => feel('tick', 'light')], [1100, onApproved]]);
  }, [shared, onApproved]);
  return (
    <Page title="GET Mobile ID" background={navy}>
      <LinearGradient colors={[navy, '#113564', '#005A96']} style={{ flex: 1 }}>
        <View style={{ alignItems: 'center', paddingTop: short ? 12 : 21, paddingBottom: short ? 24 : 40 }}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 390 220" preserveAspectRatio="none" aria-hidden>
            <Path d="M0 0H390V187Q195 246 0 187Z" fill="#DCEAF2" stroke="#FFFFFF" strokeWidth={4} />
          </Svg>
          <View style={{ position: 'absolute', top: 16, left: 18 }}><Mark name="utah" size={short ? 39 : 48} /></View>
          <View style={{ position: 'absolute', top: 16, right: 18 }}><Mark name="get" size={short ? 36 : 42} /></View>
          <Txt accessibilityRole="header" aria-level={1} style={[type(18, 23, 700, navy), { letterSpacing: 1.5 }]}>UTAH</Txt>
          <Txt style={type(14, 19, 500, navy)}>Driver’s License</Txt>
          <View style={{ marginTop: short ? 6 : 13, borderRadius: 72, borderWidth: 2, borderColor: '#FFFFFF' }}>
            <Portrait size={short ? 78 : 128} />
          </View>
        </View>
        <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: short ? 4 : 14, paddingBottom: 12, gap: short ? 10 : 18 }}>
          <View style={{ alignItems: 'center', gap: 3 }}>
            <Txt style={type(14, 19, 500, '#D0E7FA')}>GET Mobile ID</Txt>
            <Txt accessibilityLiveRegion="polite" style={type(21, 27, 700, '#FFFFFF')}>{shared ? 'Shared with Login.gov' : 'Request from Login.gov'}</Txt>
          </View>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 15, paddingHorizontal: 16, paddingTop: 3, paddingBottom: 3 }}>
            {[
              ['Name and birth date', `${name} · ${born}`],
              ['License number and expiration', `${license.number} · ${license.expires}`],
              ['License photo', 'To match your selfie'],
            ].map(([label, value], i) => (
              <View key={label} style={{ flexDirection: 'row', gap: 11, alignItems: 'center', borderTopColor: '#DDE4EA', borderTopWidth: i ? 1 : 0, minHeight: short ? 53 : 64, paddingVertical: 6 }}>
                <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#117347' }}>
                  <Icon name="check" size={14} sw={3} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={type(15, 19, 600, navy)}>{label}</Txt>
                  <Txt style={type(14, 19, 400, '#415165')}>{value}</Txt>
                </View>
              </View>
            ))}
            <Tap accessibilityRole="button" accessibilityLabel="See the data fields" disabled={shared} onPress={() => router.push('/fields')}
              style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderTopWidth: 1, borderColor: '#DDE4EA' }}>
              <Txt style={type(14, 20, 600, '#00589C')}>See the data fields</Txt>
              <Icon name="next" color="#00589C" size={16} />
            </Tap>
          </View>
          <Txt style={[type(14, 20, 400, '#FFFFFF'), { textAlign: 'center' }]}>Your address and driving privileges stay private.</Txt>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Tap accessibilityRole="button" accessibilityLabel={shared ? 'Shared' : 'Share with Login.gov'} onPress={() => setShared(true)} sound="send" disabled={shared}
              style={{ borderRadius: 27, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, backgroundColor: '#FFFFFF' }}>
              {shared ? <Icon name="check" size={20} color="#176A38" sw={3} /> : <Mark name="login" size={22} />}
              <Txt style={type(17, 22, 700, '#004D83')}>{shared ? 'Shared' : 'Share with Login.gov'}</Txt>
            </Tap>
            {shared ? <View style={{ height: 44 }} /> : <Link label="Don’t share" onPress={closeFlow} center color="#FFFFFF" />}
          </View>
        </View>
      </LinearGradient>
    </Page>
  );
}
