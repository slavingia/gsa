import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { STATE } from '../../src/ask/irs';
import { AmericaTile } from '../../src/components/america/mark';
import { Mark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Page } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { usePersona } from '../../src/store';
import { Approval } from '../../src/verifier/optics';
import { font, Header } from '../components/irs';
import { useIrs } from '../store';

const blue = '#00599C';
const line = '#D6D7D9';
const gray = '#454545';

const GETS = 'Your 2025 refund amount and its status';
const KEPT = 'Your return, income or bank accounts';

function Item({ kept, children }: { kept?: boolean; children: string }) {
  return (
    <View accessibilityRole="listitem" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 9 }}>
      <View style={{ marginTop: 2 }}><Icon name={kept ? 'close' : 'check'} size={19} sw={2.4} color={kept ? gray : '#216E46'} /></View>
      <Txt style={[font(17, 23), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}

/**
 * America asked where the person's refund is (src/ask/irs.ts). America cannot see into an IRS account, so the question
 * comes here, and nothing goes back unless the person says so on this screen. It names what America would get in
 * words: no amount shows before the face check. The answer is one short code and the state America sent, once.
 */
export default function RefundStatus() {
  const { state } = useLocalSearchParams<{ state?: string }>();
  const person = usePersona();
  const short = useShort();
  const { refund } = useIrs();
  const [face, setFace] = useState(false);
  if (!state || !STATE.test(state)) return <Redirect href="/" />;
  const back = (answer: string) => {
    router.replace('/');
    openApp('america', 'refund-status', { state, answer });
  };
  return (
    <Page title="America asks about your refund" header={<Header />}>
      {face ? <Approval onPassed={() => { setFace(false); back(refund); }} onCancel={() => setFace(false)} /> : null}
      <View style={{ flex: 1, paddingTop: short ? 16 : 28, paddingHorizontal: 22, paddingBottom: short ? 18 : 22, gap: short ? 10 : 16 }}>
        <View accessible accessibilityRole="image" accessibilityLabel="America is asking the IRS" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <AmericaTile size={short ? 34 : 44} />
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {[0, 1, 2].map((dot) => <View key={dot} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#9AA3AD' }} />)}
          </View>
          <Mark name="irs" size={short ? 34 : 44} />
        </View>
        <Txt accessibilityRole="header" aria-level={1} style={font(short ? 27 : 30, short ? 32 : 36, true)}>America wants to see your refund status</Txt>
        <Txt style={font(short ? 17 : 18, short ? 23 : 24)}>{`${person.first}, you asked America where your refund is. We tell America only if you allow it here.`}</Txt>
        <View style={{ borderWidth: 1, borderColor: line, marginTop: 2 }}>
          <View accessibilityRole="list" accessibilityLabel="America will get" style={{ paddingHorizontal: 15, paddingVertical: short ? 11 : 14, gap: 5 }}>
            <Txt style={font(17, 22, true)}>America will get</Txt>
            <Item>{GETS}</Item>
          </View>
          <View accessibilityRole="list" accessibilityLabel="America won’t get" style={{ paddingHorizontal: 15, paddingVertical: short ? 11 : 14, gap: 5, borderTopWidth: 1, borderColor: line, backgroundColor: '#F7F7F7' }}>
            <Txt style={font(17, 22, true)}>America won’t get</Txt>
            <Item kept>{KEPT}</Item>
          </View>
        </View>
        <Txt style={font(16, 21, false, gray)}>This once. America has to ask again next time.</Txt>
        <View style={{ gap: short ? 8 : 10, marginTop: 2 }}>
          <Tap accessibilityRole="button" accessibilityLabel="Allow with Face ID" accessibilityState={face ? { busy: true } : undefined} onPress={() => setFace(true)} scale={0.99} highlight="#00000022"
            style={{ minHeight: short ? 48 : 50, borderRadius: 4, backgroundColor: '#205493', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <Txt style={font(18, 24, true, '#FFFFFF')}>Allow with Face ID</Txt>
          </Tap>
          <Tap accessibilityRole="button" accessibilityLabel="Don’t allow" onPress={() => back('declined')} scale={0.99} highlight="#E7F3FF"
            style={{ minHeight: short ? 48 : 50, borderRadius: 4, borderWidth: 2, borderColor: blue, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <Txt style={font(18, 24, true, blue)}>Don’t allow</Txt>
          </Tap>
        </View>
      </View>
      <View style={{ backgroundColor: '#F3F3F3', borderTopWidth: 1, borderColor: line, paddingHorizontal: 22, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Icon name="lock" color={gray} size={18} />
        <Txt style={font(16, 22, false, gray)}>Internal Revenue Service</Txt>
      </View>
    </Page>
  );
}
