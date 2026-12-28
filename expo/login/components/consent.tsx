import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { feel, timeline } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { usePersona } from '../../src/store';
import { type } from '../../src/theme';
import { Mark, Portrait, StateTile } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { Link, linkTarget, Page } from '../../src/components/portal/page';
import { useSenderWords } from '../../src/components/portal/sender';

const night = '#101319';
const navy = '#181B3F';

export function Consent({ onApproved }: { onApproved: () => void }) {
  const { name, born, license } = usePersona();
  const short = useShort();
  const [shared, setShared] = useState(false);
  useEffect(() => {
    if (shared) return timeline([[400, () => feel('tick', 'light')], [1100, onApproved]]);
  }, [shared, onApproved]);
  const { purpose } = useSenderWords();
  return (
    <Page title="Your phone’s wallet" background={night}>
      <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: short ? 10 : 18, paddingBottom: 12, gap: short ? 9 : 16 }}>
        <Txt style={[type(13, 18, 600, '#9BA6B8'), { textAlign: 'center', letterSpacing: 0.4 }]}>Your phone’s wallet</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 16, padding: short ? 12 : 15, backgroundColor: '#DCEAF2' }}>
          <Portrait size={short ? 50 : 62} />
          <View style={{ flex: 1, gap: 1 }}>
            <Txt style={[type(12, 16, 700, navy), { letterSpacing: 1.3 }]}>UTAH</Txt>
            <Txt style={type(17, 22, 700, navy)}>{name}</Txt>
            <Txt style={type(13.5, 18, 500, '#34466B')}>State-endorsed digital identity</Txt>
          </View>
          <StateTile size={short ? 38 : 46} />
        </View>
        <View style={{ alignItems: 'center', gap: 3 }}>
          <Txt accessibilityRole="header" aria-level={1} accessibilityLiveRegion="polite" style={type(21, 27, 700, '#FFFFFF')}>{shared ? 'Shared with Login.gov' : 'Request from Login.gov'}</Txt>
          <Txt style={type(14, 19, 500, '#B9C4D6')}>{purpose}</Txt>
        </View>
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 15, paddingHorizontal: 16, paddingTop: 3, paddingBottom: 3 }}>
          {[
            ['Name', name],
            ['Birth date', born],
            ['ID number and expiration', `${license.number} · ${license.expires}`],
          ].map(([label, value], i) => (
            <View key={label} style={{ flexDirection: 'row', gap: 11, alignItems: 'center', borderTopColor: '#DDE4EA', borderTopWidth: i ? 1 : 0, minHeight: short ? 48 : 58, paddingVertical: 5 }}>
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
        <View style={{ gap: 4 }}>
          <Txt style={[type(14, 20, 400, '#FFFFFF'), { textAlign: 'center' }]}>Your photo, address and driving privileges stay here.</Txt>
          <Txt style={[type(14, 20, 400, '#B9C4D6'), { textAlign: 'center' }]}>Utah isn’t told where or when you use this.</Txt>
        </View>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Tap accessibilityRole="button" accessibilityLabel={shared ? 'Shared' : 'Share with Login.gov'} onPress={() => setShared(true)} sound="send" disabled={shared}
            style={{ borderRadius: 27, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, backgroundColor: '#FFFFFF' }}>
            {shared ? <Icon name="check" size={20} color="#176A38" sw={3} /> : <Mark name="login" size={22} />}
            <Txt style={type(17, 22, 700, '#004D83')}>{shared ? 'Shared' : 'Share with Login.gov'}</Txt>
          </Tap>
          {shared ? <View style={{ height: 44 }} /> : (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
              <Link label="Don’t share" onPress={closeFlow} center color="#FFFFFF" />
              <Link label="Verify another way" onPress={() => router.replace('/ways')} center color="#FFFFFF" />
            </View>
          )}
        </View>
      </View>
    </Page>
  );
}
