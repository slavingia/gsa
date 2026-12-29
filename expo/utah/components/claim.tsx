import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { LoginWithAmerica } from '../../src/components/america/login-with';
import { AmericaTile } from '../../src/components/america/mark';
import { PrintedMark, StateTile } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Page } from '../../src/components/portal/daylight';
import { chevron, Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { usePersona } from '../../src/store';
import { type } from '../../src/theme';
import { useClaim, verifyWithAmerica } from '../store';

// The page's look is the one the Medicaid review's pages for the same department already have (portal/dws.tsx).
const navy = '#071D49';
const ink = '#131F48';
const body = '#333333';
const line = '#D9DEE7';
const green = '#216E46';
const web = Platform.OS === 'web';
const sans = (size: number, height: number, bold = false, color = body) => ({ ...type(size, height, bold ? 700 : 400, color), ...(web ? { fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif', fontWeight: bold ? '700' as const : '400' as const } : {}) });

function Header() {
  const short = useShort();
  return (
    <View>
      <View accessible accessibilityRole="image" accessibilityLabel="Utah Department of Workforce Services" style={{ minHeight: short ? 58 : 70, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
        <PrintedMark name="dwsWordmark" width={176} height={56} />
      </View>
      <View style={{ backgroundColor: navy, paddingHorizontal: 18, paddingVertical: short ? 9 : 12 }}>
        <Txt style={sans(16, 21, true, '#FFFFFF')}>My Unemployment</Txt>
      </View>
    </View>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <View style={{ borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 16, gap: 12 }}>{children}</View>;
}

/** Something still to do for the claim that this concept does not draw, so it is a line and not a button. */
function Later({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderColor: line }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#8A94A6' }} />
      <View style={{ flex: 1 }}>
        <Txt style={sans(16.5, 22, true, ink)}>{title}</Txt>
        <Txt style={sans(15, 21)}>{sub}</Txt>
      </View>
    </View>
  );
}

function Gets({ kept, children }: { kept?: boolean; children: string }) {
  return (
    <View accessibilityRole="listitem" style={{ flexDirection: 'row', gap: 9 }}>
      <Icon name={kept ? 'close' : 'check'} size={19} sw={2.4} color={kept ? '#5B6474' : green} />
      <Txt style={[sans(15.5, 21), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}

/**
 * A claim in Utah's My Unemployment, with the one step the state will not pay without: proving who is filing. Today
 * that step is an identity check at Login.gov for each new or reopened claim, whether or not the person has an account
 * there. Here a look at the phone shows Utah its own credential, and the step is done.
 */
export function Claim() {
  const { checked, failed } = useClaim();
  const { first, walletId } = usePersona();
  const short = useShort();
  const state = checked?.by === 'state';
  return (
    <Page title="My Unemployment" header={<Header />} enter={false} background="#F4F6FA">
      <View style={{ padding: 18, gap: short ? 12 : 16 }}>
        <View style={{ gap: 4 }}>
          <Txt accessibilityRole="header" aria-level={1} style={sans(short ? 25 : 28, short ? 31 : 34, true, ink)}>{checked ? `Thanks, ${first}. We know it’s you.` : 'We have your claim'}</Txt>
          <Txt accessibilityLiveRegion="polite" style={sans(17, 24)}>{checked ? 'Your claim can move forward. Workforce Services decides it.' : 'We can’t pay it until you show us it’s you.'}</Txt>
        </View>
        <Card>
          <Txt accessibilityRole="header" aria-level={2} style={sans(19, 24, true, ink)}>To do</Txt>
          {checked ? (
            <View accessible accessibilityLabel={`Identity verified. ${checked.name}. ${state ? 'State-Endorsed Digital Identity. Utah’s signature checked.' : 'Name verified by America.'}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderRadius: 10, padding: 12, backgroundColor: '#EAF5EE' }}>
              {state ? <StateTile size={42} /> : <AmericaTile size={42} />}
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={sans(17, 22, true, green)}>Identity verified</Txt>
                <Txt style={sans(15.5, 21, true, ink)}>{checked.name}</Txt>
                <Txt style={sans(14.5, 20)}>{state ? 'State-Endorsed Digital Identity. Utah’s signature checked.' : 'Name verified by America'}</Txt>
              </View>
              <Icon name="check" size={26} sw={2.8} color={green} />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <View style={{ gap: 2 }}>
                <Txt style={sans(17, 22, true, ink)}>Verify your identity</Txt>
                <Txt style={sans(15.5, 22)}>{walletId === 'state' ? 'Use the Utah digital identity on your phone. One look, nothing to upload.' : 'Use an ID that America checks. Nothing to upload here.'}</Txt>
              </View>
              {failed ? <Txt accessibilityLiveRegion="polite" style={sans(15.5, 21, true, '#B50909')}>We couldn’t check that. Nothing was saved. Please try again.</Txt> : null}
              <LoginWithAmerica verb="Verify with" onPress={verifyWithAmerica} />
              <View accessibilityRole="list" accessibilityLabel="What Utah gets" style={{ gap: 5 }}>
                <Gets>Your name</Gets>
                {walletId === 'state' ? <Gets>Proof that Utah endorsed your identity</Gets> : null}
                <Gets kept>No photo, selfie or Social Security number</Gets>
              </View>
            </View>
          )}
          <View>
            <Later title="Register for work" sub="Within 10 working days" />
            <Later title="File your weekly claim" sub="Every week, starting Sunday" />
          </View>
        </Card>
        {checked ? (
          <Tap accessibilityRole="button" accessibilityLabel="See what else can help. Opens America" onPress={() => openApp('america', 'help')} scale={0.99} highlight="#E9EEF7"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 14, minHeight: 68, overflow: 'hidden' }}>
            <AmericaTile size={40} />
            <View style={{ flex: 1 }}>
              <Txt style={sans(16.5, 22, true, ink)}>See what else can help</Txt>
              <Txt style={sans(15, 20)}>Opens America. Utah isn’t told what you ask.</Txt>
            </View>
            {chevron}
          </Tap>
        ) : <Txt style={[sans(15, 21), { textAlign: 'center' }]}>No smartphone, or no ID on it? Call Workforce Services or visit an employment center.</Txt>}
      </View>
    </Page>
  );
}
