import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { CardTile, Stamp } from '../components/cards';
import { Segmented } from '../components/controls';
import { Button } from '../components/glass';
import { Officer } from '../components/officer';
import { Portrait } from '../components/marks';
import { Screen } from '../components/screen';
import { Icon, Intro, Note, Seal, Sheet, Txt } from '../components/ui';
import type { Copyable } from '../data';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { marriage, storyDate } from '../proof/marriage';
import { sample, testKey } from '../proof/marriage.json';
import { checkSample } from '../proof/mdl';
import { useShowing, type Showing } from '../store';
import { C, type } from '../theme';

function CheckHeading({ app, source, countdown }: { app: boolean; source?: Copyable; countdown?: string }) {
  const short = useShort();
  const compact = !app && !!countdown;
  const address = (
    <View style={{ height: 30, paddingHorizontal: 16, borderRadius: 15, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="lock" size={13} sw={2.4} color={C.green} />
      <Txt style={type(13.5, 18, 600)}>login.gov</Txt>
    </View>
  );
  return (
    <View style={{ backgroundColor: app ? '#EEF2F8' : '#E4E8EF', borderBottomWidth: 1, borderColor: C.hair }}>
      {!app && !compact ? <View style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>{address}</View> : null}
      <View style={{
        minHeight: short && app ? 38 : 46, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center',
        justifyContent: 'space-between', gap: 8, backgroundColor: app || compact ? 'transparent' : '#FFFFFF',
      }}>
        {app ? <Seal size={20} /> : null}
        {compact ? address : <Txt style={[type(14.5, 19, 700), { flex: 1 }]}>Credential check</Txt>}
        {countdown ? <Txt style={[type(13.5, 18, 600), { fontVariant: ['tabular-nums'] }]}>{countdown} left</Txt> : null}
        {source ? <CardTile id={source} width={42} /> : null}
      </View>
    </View>
  );
}

function useSignature(signed: Showing['signed']) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof checkSample>>>();
  useEffect(() => {
    if (!signed) return;
    let live = true;
    checkSample(sample, testKey, storyDate, marriage).then((value) => {
      if (live) setResult(value);
    });
    return () => { live = false; };
  }, [signed]);
  return signed ? result : 'verified';
}

/**
 * The other side of a code: what the person who scans it sees. It opens in the Login.gov app if they have it and
 * in a browser if they do not. They get the answer, a photo to match, and nothing the holder left switched off.
 */
export default function Check() {
  const short = useShort();
  const { showing, left } = useShowing();
  const [where, setWhere] = useState(0);
  const signature = useSignature(showing?.signed);
  if (!showing) return <Redirect href="/" />;
  if (showing.checkpoint) return <Officer showing={showing} left={left} />;
  const { what, by, photo, facts, kept } = showing;
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const lines = facts.filter(([label]) => label !== what);
  const dense = short || lines.length >= 3 || (where === 1 && lines.length > 1);
  return (
    <Screen
      title="What they see"
      nav="back"
      lead={left ? (where === 0 ? 'Opened in the Login.gov app.' : 'Opened in the checker’s browser.') : 'Ask for a new code to check again.'}
      actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      {dense ? null : <Intro>These are the details you shared.</Intro>}
      <View style={{ marginTop: short ? 8 : 14 }}>
        <Segmented label="Where it opens" options={['With the app', 'In a browser']} index={where} onChange={setWhere} />
      </View>
      <Sheet mt={short ? 10 : 14}>
        <CheckHeading app={where === 0} source={left ? showing.source : undefined} countdown={dense && left ? time : undefined} />
        {left && signature !== 'verified' ? (
          <View accessibilityLiveRegion="polite" style={{ padding: 18, gap: 6 }}>
            <Txt style={type(20, 24, 700, signature ? C.red : C.ink)}>{signature ? 'Signature didn’t pass' : 'Checking the signature'}</Txt>
            <Txt style={type(15, 20, 400, C.ink2)}>{signature ? 'Ask for the paper record instead.' : `Issued by the ${by}.`}</Txt>
          </View>
        ) : left ? (
          <View style={{ paddingHorizontal: 18, paddingTop: short ? 10 : 18, paddingBottom: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: short ? 10 : 16 }}>
              <Stamp size={48} fill={C.green} check="#FFFFFF" delay={260} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{showing.recipient ? 'Signature confirmed' : what + ' confirmed'}</Txt>
                <Txt style={type(14, 19, 400, C.ink2)}>{showing.recipient ? 'Checked with the ' + by : 'Verified by ' + by}</Txt>
              </View>
            </View>
            {photo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: short ? 62 : 84, paddingVertical: short ? 6 : 10, borderTopWidth: 1, borderColor: C.hair }}>
                <Portrait size={short ? 48 : 60} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Txt style={type(16, 21, 600)}>Match the photo</Txt>
                  <Txt style={type(13.5, 18, 400, C.ink2)}>to the person in front of you.</Txt>
                </View>
              </View>
            ) : null}
            {lines.map(([label, value]) => (
              <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: short ? 32 : dense ? 42 : 46, paddingVertical: short ? 5 : 8, borderTopWidth: 1, borderColor: C.hair }}>
                <Txt style={type(14, 19, 400, C.ink2)}>{label}</Txt>
                <Txt style={[type(15.5, 20, 600), { flex: 1, textAlign: 'right' }]}>{value}</Txt>
              </View>
            ))}
            {dense ? null : (
              <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: 14 }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt style={[type(11, 14, 700, C.ink2), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>Checked</Txt>
                  <Txt style={type(15, 19, 600)}>Just now</Txt>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt style={[type(11, 14, 700, C.ink2), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>Good for</Txt>
                  <Txt style={[type(15, 19, 600, C.ink), { fontVariant: ['tabular-nums'] }]}>{time}</Txt>
                </View>
              </View>
            )}
          </View>
        ) : (
          <View accessibilityLiveRegion="polite" style={{ padding: 18, gap: 6 }}>
            <Txt style={type(20, 24, 700, C.red)}>Code expired</Txt>
            <Txt style={type(15, 20, 400, C.ink2)}>Ask the person to show a new code.</Txt>
          </View>
        )}
      </Sheet>
      {left && kept ? <Note>Not sent: {kept}.</Note> : null}
      {left && showing.signed && signature === 'verified' ? <Note>{`The reader checked the signature without contacting the ${by}.`}</Note> : null}
    </Screen>
  );
}
