import { Redirect, router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Tap } from '../components/motion';
import { AccessTerm } from '../components/request';
import { Screen } from '../components/screen';
import { Sheet, Txt } from '../components/ui';
import { INCOME_CHANGES, listNames } from '../data';
import { useShort } from '../frame';
import { declineReview, usePersona, useReview, useWallet } from '../store';
import { C, type } from '../theme';

function Change({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={{ minHeight: 44, marginVertical: -14, marginRight: -8, paddingHorizontal: 8, justifyContent: 'center' }}>
      <Txt style={type(14, 19, 600, C.blue)}>{label}</Txt>
    </Tap>
  );
}

type FactProps = { label: string; value: string; detail?: string; source: string; flag?: string; action?: ReactNode };

function Fact({ label, value, detail, source, flag, action }: FactProps) {
  const short = useShort();
  return (
    <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: short ? 8 : 10, gap: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Txt style={[type(11, 16, 700, C.ink2), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>{label}</Txt>
        {action}
      </View>
      <Txt style={type(16, 21, 600)}>{value}</Txt>
      {detail ? <Txt style={type(14, 19, 400, '#3A4354')}>{detail}</Txt> : null}
      {flag ? <Txt style={type(14, 19, 600, C.blue)}>{flag}</Txt> : null}
      <Txt style={type(13, 17, 400, C.ink2)}>{source}</Txt>
    </View>
  );
}

export default function Renewal() {
  const found = useReview();
  const person = usePersona();
  const { children, address } = useWallet();
  const short = useShort();
  if (!found) return <Redirect href="/share" />;
  const { renewal, review } = found;
  if (renewal.status === 'renewed' || renewal.status === 'follow') return <Redirect href="/medicaid" />;

  const kids = children.map((child) => child.first);
  const differ = renewal.records === 'differ';
  const change = renewal.change ? INCOME_CHANGES[renewal.change] : null;
  const lead = change ? 'DWS will ask one follow-up. Coverage continues.'
    : differ ? 'Two wage records differ. DWS may ask one thing.'
    : renewal.status === 'declined' ? 'You declined earlier. You can still approve.'
    : 'A one-time share. Using this app is optional.';
  const decline = () => {
    declineReview();
    router.replace('/renewal-declined');
  };
  const another = <Button label="Renew another way" onPress={() => router.push('/renewal-ways')} />;

  return (
    <Screen
      title="Medicaid review"
      nav="close"
      lead={lead}
      actions={
        <>
          <Button primary label={change ? 'Approve and send' : 'Approve and renew'} onPress={() => router.replace('/renewal-check')} sound="send" />
          {renewal.status === 'declined' ? another : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 2 }}><Button label="Decline" onPress={decline} sound="back" /></View>
              <View style={{ flex: 3 }}>{another}</View>
            </View>
          )}
        </>
      }>
      <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: short ? 12 : 18, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Mark name="dws" size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>Utah Medicaid review</Txt>
            <Txt style={type(14, 19, 400, C.ink2)}>Department of Workforce Services</Txt>
          </View>
        </View>
        <Txt style={[type(15, 21, 400, '#2A3447'), { paddingTop: short ? 8 : 12, paddingBottom: short ? 10 : 14 }]}>
          Utah decides your children’s coverage. With your approval, Login.gov sends DWS the federal records it needs. Utah already has the rest.
        </Txt>
        <Fact label="Who you are" value={person.name} detail={`Born ${person.born} · parent of ${listNames(kids)}`} source="Signed in with your Utah digital identity" />
        <Fact
          label="Household"
          value={`${kids.length + 2} people`}
          detail={`You, ${listNames([review.spouse, ...kids])}`}
          source="From your Family card and your 2025 tax return"
          action={<Change label="Add a child" name="Add a child to your household" onPress={() => router.push('/family')} />}
        />
        <Fact
          label="Address"
          value={address.current}
          detail={address.pending ? `A letter is on its way to ${address.pending}` : undefined}
          source="From your Verified person card · confirmed by mail"
          action={<Change label="I moved" name="I moved to a new address" onPress={() => router.push('/address')} />}
        />
        <Fact
          label="Income"
          value={review.pay}
          detail={`${review.employer} · ${review.monthly.toLowerCase()}`}
          flag={change ? `You said: ${change.said.toLowerCase()}` : differ ? `Utah wage records also list ${review.other.employer}: ${review.other.wages}` : undefined}
          source="From the IRS · Utah already has its own wage records"
          action={<Change label={change ? 'Edit' : 'This changed'} name={change ? 'Edit your income change' : 'This changed, income'} onPress={() => router.push('/renewal-change')} />}
        />
        <Fact label="Other coverage" value={review.coverage} source="Utah already has this · DWS case records" />
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: short ? 8 : 14 }}>
          <AccessTerm label="Access" value="One time" />
          <AccessTerm label="Due" value={review.due.split(',')[0]} />
          <AccessTerm label="Logged in" value="Activity" />
        </View>
      </Sheet>
    </Screen>
  );
}
