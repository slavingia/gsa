import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { useShort } from '../../frame';
import { closeFlow } from '../../navigation';
import { useReview } from '../../store';
import { type } from '../../theme';
import { PrintedMark } from '../marks';
import { Tap } from '../motion';
import { Icon, Txt, type IconName } from '../ui';
import { Close, linkTarget, Page } from './page';

const navy = '#071D49';
const ink = '#131F48';
const body = '#333333';
const web = Platform.OS === 'web';
const sans = (size: number, height: number, bold = false, color = body) => ({ ...type(size, height, bold ? 700 : 400, color), ...(web ? { fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif', fontWeight: bold ? '700' as const : '400' as const } : {}) });
const slab = (size: number, height: number, color = ink) => ({ ...type(size, height, 800, color), ...(web ? { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '700' as const } : {}) });

function DwsPage({ title, heading, children }: { title: string; heading: string; children: ReactNode }) {
  const short = useShort();
  const header = (
    <View>
      <View style={{ minHeight: short ? 60 : 72, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF' }}>
        <View accessible accessibilityRole="image" accessibilityLabel="Utah Department of Workforce Services">
          <PrintedMark name="dwsWordmark" width={176} height={56} />
        </View>
        <Close onPress={closeFlow} />
      </View>
      <View style={{ backgroundColor: navy, paddingHorizontal: 18, paddingVertical: short ? 9 : 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt style={sans(16, 21, true, '#FFFFFF')}>Assistance</Txt>
        <Txt style={sans(15, 21, false, '#FFFFFF')}>Medicaid review</Txt>
      </View>
    </View>
  );
  return (
    <Page title={title} header={header} enter={false}>
      <View style={{ paddingHorizontal: 20, paddingTop: short ? 18 : 26, paddingBottom: 22, gap: short ? 12 : 16 }}>
        <Txt accessibilityRole="header" aria-level={1} style={[slab(short ? 23 : 25, short ? 28 : 31), { textTransform: 'uppercase', letterSpacing: 0.3 }]}>{heading}</Txt>
        {children}
      </View>
    </Page>
  );
}

function Callout({ children }: { children: string }) {
  return (
    <View style={{ backgroundColor: '#F1F4F9', borderLeftWidth: 5, borderLeftColor: navy, paddingHorizontal: 14, paddingVertical: 12 }}>
      <Txt style={sans(16, 23, true, ink)}>{children}</Txt>
    </View>
  );
}

function Way({ icon, title, lines, first }: { icon: IconName; title: string; lines: string[]; first?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 13, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderColor: '#D9DEE7' }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: navy, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={sans(17, 23, true, ink)}>{title}</Txt>
        {lines.map((line) => <Txt key={line} style={sans(15.5, 22)}>{line}</Txt>)}
      </View>
    </View>
  );
}

function Primary({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.986} highlight="#FFFFFF22"
      style={{ backgroundColor: navy, minHeight: 50, borderRadius: 25, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Txt style={[sans(17, 22, true, '#FFFFFF'), { textAlign: 'center' }]}>{label}</Txt>
    </Tap>
  );
}

function Plain({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} sound="back" scale={0.99}
      style={{ ...linkTarget, minHeight: 44, paddingVertical: 8, alignSelf: 'center', justifyContent: 'center' }}>
      <Txt style={[sans(16, 22, true, '#062F6E'), { textDecorationLine: 'underline' }]}>{label}</Txt>
    </Tap>
  );
}

export function Ways() {
  const found = useReview();
  const follow = found?.renewal.status === 'follow';
  const due = follow ? found?.review.followUp.due : found?.review.due;
  return (
    <DwsPage title="Other ways to complete your review" heading={follow ? 'Ways to send it to DWS' : 'Other ways to complete your review'}>
      <Callout>Using the Login.gov app is optional. If you don’t use it, your coverage is not affected.</Callout>
      <Txt style={sans(16, 23)}>{follow ? `Send what DWS asked for by ${due}. Choose the way that works for you.` : `Your review is due ${due}. Choose the way that works for you.`}</Txt>
      <View>
        <Way first icon="doc" title="Online" lines={['jobs.utah.gov/mycase', follow ? 'Upload it in myCase.' : 'Complete your review in myCase.']} />
        <Way icon="phone" title="By phone" lines={['1-866-435-7414 or 801-526-0950', 'Monday – Friday, 8 am – 5 pm']} />
        <Way icon="mail" title="By mail" lines={['Department of Workforce Services', 'Imaging Operations', 'PO Box 143245', 'Salt Lake City, UT 84114-3245']} />
        <Way icon="print" title="By fax" lines={['1-877-313-4717 or 801-526-9500']} />
        <Way icon="building" title="In person" lines={['Any DWS Employment Center', 'Monday – Friday, 8 am – 5 pm']} />
      </View>
      <Txt style={sans(15.5, 22)}>If you need help or more time, call DWS before the due date.</Txt>
      <Plain label="Done" onPress={closeFlow} />
    </DwsPage>
  );
}

export function Declined() {
  const found = useReview();
  const due = found?.review.due;
  const steps = [
    'This month, DWS will try to complete your review with the records it already has.',
    `If DWS can’t, it will mail you a review form. Return it by ${due}.`,
    'When DWS confirms your children are still eligible, it will send you a Review Complete Notice.',
  ];
  return (
    <DwsPage title="Nothing was shared" heading="Nothing was shared">
      <Callout>Using the Login.gov app is optional. Declining does not affect your coverage.</Callout>
      <Txt style={sans(16, 23)}>We did not receive anything from your wallet, the IRS or Utah wage records. Your regular review still applies.</Txt>
      <Txt accessibilityRole="header" aria-level={2} style={sans(18, 24, true, ink)}>What happens next</Txt>
      <View style={{ gap: 10 }}>
        {steps.map((text, i) => (
          <View key={text} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: navy, alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={sans(15, 20, true, '#FFFFFF')}>{String(i + 1)}</Txt>
            </View>
            <Txt style={[sans(16, 23), { flex: 1 }]}>{text}</Txt>
          </View>
        ))}
      </View>
      <View style={{ gap: 6, marginTop: 4 }}>
        <Primary label="See other ways to complete your review" onPress={() => router.replace('/renewal-ways')} />
        <Plain label="Done" onPress={closeFlow} />
      </View>
    </DwsPage>
  );
}
