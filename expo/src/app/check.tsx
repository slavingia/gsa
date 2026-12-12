import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Stamp } from '../components/cards';
import { Segmented } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Icon, Intro, Note, Seal, Sheet, Txt } from '../components/ui';
import { useShowing } from '../store';
import { C, type } from '../theme';

/** How long a code stays good after it is scanned, in seconds. */
const LIFE = 57;

/** Stamped across the checker's screen, so a picture of it cannot pass for a real result. */
const SAMPLE = (
  <View style={{ borderWidth: 1.5, borderColor: C.red, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1, transform: [{ rotate: '-4deg' }] }}>
    <Txt style={[type(11, 15, 800, C.red), { letterSpacing: 1.2 }]}>SAMPLE</Txt>
  </View>
);

/**
 * The other side of a code: what the person who scans it sees. It opens in the Login.gov app if they have it and
 * in a browser if they do not. They get the answer, a photo to match, and nothing the holder left switched off.
 */
export default function Check() {
  const { what, by, photo, facts, kept } = useShowing();
  const [where, setWhere] = useState(0);
  const [left, setLeft] = useState(LIFE);
  useEffect(() => {
    const tick = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(tick);
  }, []);
  // A line that only repeats the headline is left out.
  const lines = facts.filter(([label]) => label !== what);
  return (
    <Screen
      title="What they see"
      nav="back"
      lead={where === 0 ? 'In the Login.gov app, so it comes from Login.gov.' : 'On login.gov. The address bar is how they know.'}
      actions={<Button primary label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} sound="back" />}>
      <Intro>Scanning the code opens this on their phone. No account needed.</Intro>
      <View style={{ marginTop: 14 }}>
        <Segmented label="Where it opens" options={['With the app', 'In a browser']} index={where} onChange={setWhere} />
      </View>
      <Sheet mt={14}>
        {where === 0 ? (
          <View style={{ height: 46, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EEF2F8', borderBottomWidth: 1, borderColor: C.hair }}>
            <Seal size={20} />
            <Txt style={[type(14.5, 19, 700), { flex: 1 }]}>Credential check</Txt>
            {SAMPLE}
          </View>
        ) : (
          <View style={{ backgroundColor: '#E4E8EF', borderBottomWidth: 1, borderColor: C.hair }}>
            <View style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ height: 30, paddingHorizontal: 16, borderRadius: 15, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="lock" size={13} sw={2.4} color={C.green} />
                <Txt style={type(13.5, 18, 600)}>login.gov</Txt>
              </View>
            </View>
            <View style={{ height: 40, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF' }}>
              <Txt style={[type(14.5, 19, 800), { flex: 1 }]}>Credential check</Txt>
              {SAMPLE}
            </View>
          </View>
        )}
        <View style={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 16 }}>
            <Stamp size={48} fill={C.green} check="#FFFFFF" delay={260} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{what} confirmed</Txt>
              <Txt style={type(14, 19, 400, C.ink2)}>Verified by {by}</Txt>
            </View>
          </View>
          {photo ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 84, paddingVertical: 10, borderTopWidth: 1, borderColor: C.hair }}>
              <View accessibilityLabel="Where the holder’s photo goes" style={{ width: 52, height: 64, borderRadius: 8, backgroundColor: '#E8EDF5', borderWidth: 1, borderColor: 'rgba(20,33,61,0.07)', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
                <Icon name="person" size={46} color="#9AA6BC" sw={1.6} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={type(16, 21, 600)}>Match the photo</Txt>
                <Txt style={type(13.5, 18, 400, C.ink2)}>to the person in front of you.</Txt>
              </View>
            </View>
          ) : null}
          {lines.map(([label, value]) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 8, borderTopWidth: 1, borderColor: C.hair }}>
              <Txt style={type(14, 19, 400, C.ink2)}>{label}</Txt>
              <Txt style={[type(15.5, 20, 600), { flex: 1, textAlign: 'right' }]}>{value}</Txt>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: 14 }}>
            <View style={{ flex: 1, gap: 3 }}>
              <Txt style={[type(10, 13, 700, C.ink2), { letterSpacing: 1.1, textTransform: 'uppercase' }]}>Checked</Txt>
              <Txt style={type(15, 19, 600)}>Just now</Txt>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Txt style={[type(10, 13, 700, C.ink2), { letterSpacing: 1.1, textTransform: 'uppercase' }]}>{left ? 'Good for' : 'Code'}</Txt>
              <Txt style={[type(15, 19, 600, left ? C.ink : C.red), { fontVariant: ['tabular-nums'] }]}>{left ? `0:${String(left).padStart(2, '0')}` : 'Expired'}</Txt>
            </View>
          </View>
        </View>
      </Sheet>
      {kept ? <Note>Not sent: {kept}.</Note> : null}
    </Screen>
  );
}
