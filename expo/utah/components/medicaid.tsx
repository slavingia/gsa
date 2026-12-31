import { View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { LoginWithAmerica } from '../../src/components/america/login-with';
import { AmericaTile } from '../../src/components/america/mark';
import { StepMark } from '../../src/components/controls';
import { Tap } from '../../src/components/motion';
import { Page } from '../../src/components/portal/daylight';
import { chevron, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { usePersona } from '../../src/store';
import { applyWithAmerica, useApplication } from '../medicaid';
import { Card, Gets, Header, ink, line, sans } from './dws';

function Step({ state, title, sub, first }: { state: 'done' | 'busy' | 'idle'; title: string; sub: string; first?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${title}. ${sub}. ${state === 'done' ? 'Done' : state === 'busy' ? 'Under way' : 'Next'}`} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: line }}>
      <StepMark state={state} />
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={sans(16.5, 22, true, ink)}>{title}</Txt>
        <Txt style={sans(15, 21)}>{sub}</Txt>
      </View>
    </View>
  );
}

/**
 * A Medicaid application from someone with a foreign passport and no Social Security number. America proves who they
 * are and shares what they agree to. Everything after that is Utah's, as it is today: Utah asks USCIS about status and
 * Utah decides. The page never says what USCIS answered or that anyone qualifies.
 */
export function Medicaid() {
  const { shared, answered } = useApplication();
  const { first, itin } = usePersona();
  const short = useShort();
  const passport = !!shared?.got.includes('passport');
  return (
    <Page title="Medicaid application" header={<Header section="Medicaid application" />} enter={false} background="#F4F6FA">
      <View style={{ padding: 18, gap: short ? 12 : 16 }}>
        <View style={{ gap: 4 }}>
          <Txt accessibilityRole="header" aria-level={1} style={sans(short ? 25 : 28, short ? 31 : 34, true, ink)}>{shared ? `Thanks, ${first}. We know it’s you.` : 'First, who’s applying?'}</Txt>
          <Txt accessibilityLiveRegion="polite" style={sans(17, 24)}>{shared ? 'Your application isn’t decided yet. Here’s what happens next.' : 'You don’t need a Social Security number or a U.S. license.'}</Txt>
        </View>
        {shared ? (
          <Card>
            <View accessibilityLiveRegion="polite">
              <Step first state="done" title="Identity" sub={passport ? `${shared.name}, from the chip in a passport ${itin ? `${itin.country} issued` : ''}`.trim() + (shared.inPerson ? '. Checked in person by our employee' : '') : `${shared.name}, verified by America`} />
              <Step state={answered ? 'done' : passport ? 'busy' : 'idle'} title="Immigration status"
                sub={answered ? 'USCIS answered Utah. A caseworker reads it.' : passport ? 'Utah is asking USCIS' : 'Utah will ask you for a document number'} />
              <Step state="idle" title="Decision" sub="Utah applies its rules and writes to you" />
            </View>
          </Card>
        ) : (
          <Card>
            <Txt accessibilityRole="header" aria-level={2} style={sans(17, 22, true, ink)}>Use your passport and your phone</Txt>
            <LoginWithAmerica verb="Verify with" onPress={() => applyWithAmerica()} />
            <View accessibilityRole="list" accessibilityLabel="What Utah gets" style={{ gap: 5 }}>
              <Gets>Your name, birth date and passport number</Gets>
              <Gets kept>No photo or selfie</Gets>
            </View>
          </Card>
        )}
        <View style={{ borderLeftWidth: 4, borderLeftColor: '#C28A00', backgroundColor: '#FFF8E5', paddingHorizontal: 14, paddingVertical: 11 }}>
          <Txt style={sans(15, 21)}>Proving who you are doesn’t decide what you get. Some people qualify for full Medicaid, others for emergency care only.</Txt>
        </View>
        {shared ? (
          <Tap accessibilityRole="button" accessibilityLabel="See what you shared. Opens America" onPress={() => openApp('america', 'activity')} scale={0.99} highlight="#E9EEF7"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 14, minHeight: 68, overflow: 'hidden' }}>
            <AmericaTile size={40} />
            <View style={{ flex: 1 }}>
              <Txt style={sans(16.5, 22, true, ink)}>See what you shared</Txt>
              <Txt style={sans(15, 20)}>Opens America</Txt>
            </View>
            {chevron}
          </Tap>
        ) : <>
          <Tap accessibilityRole="button" accessibilityLabel="At an office now? Have an employee check your passport. No selfie. Opens America" onPress={() => applyWithAmerica('in-person')} scale={0.99} highlight="#E9EEF7"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 14, minHeight: 68, overflow: 'hidden' }}>
            <View style={{ flex: 1 }}>
              <Txt style={sans(16.5, 22, true, ink)}>At an office now?</Txt>
              <Txt style={sans(15, 20)}>Have an employee check your passport. No selfie.</Txt>
            </View>
            {chevron}
          </Tap>
          <Txt style={[sans(15, 21), { textAlign: 'center' }]}>You can also apply on paper at an office, by mail or by fax.</Txt>
        </>}
      </View>
    </Page>
  );
}
