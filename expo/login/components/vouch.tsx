import { router } from 'expo-router';
import { View } from 'react-native';

import { displayDate } from '../../src/data';
import { useShort } from '../../src/frame';
import { sample } from '../../src/proof/vouch.json';
import { cancelSignIn, usePersona } from '../../src/store';
import { type } from '../../src/theme';
import { Mark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { Action, blue, Body, gray, ink, Link, LoginHeader, Page, Title } from '../../src/components/portal/page';

/**
 * Login.gov's side of the hand-off from the Trump Accounts app. Treasury has already checked this person's ID, so
 * Login.gov offers to accept that check instead of running its own. The rows are read from the statement Treasury
 * signed, so what the person agrees to is exactly what the next screen checks. Nothing is accepted until then,
 * and the usual ways to verify stay one tap away.
 */
export function Vouch() {
  const person = usePersona();
  const short = useShort();
  const { fields } = sample;
  const rows = [
    ['Your name', `${fields.given_name} ${fields.family_name}`],
    ['Date of birth', displayDate(fields.birth_date)],
    ['ID check', `${fields.evidence} · today`],
    ['Account', `${fields.child_given_name} ${fields.child_family_name}’s Trump Account, which you manage`],
  ];
  const account = (
    <Tap accessibilityRole="button" accessibilityLabel={`Account and settings, ${person.initials}`} onPress={() => router.push('/account')}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F1FA' }}>
      <Txt style={type(15, 20, 700, '#153E75')}>{person.initials}</Txt>
    </Tap>
  );
  return (
    <Page title="Use Treasury’s ID check" header={<LoginHeader right={account} />}>
      <View style={{ paddingHorizontal: 22, paddingTop: short ? 18 : 32, paddingBottom: 15, gap: short ? 12 : 20 }}>
        <View style={{ gap: 10 }}>
          <Title>Use Treasury’s ID check</Title>
          <Body>Trump Accounts has already checked your ID. Login.gov can accept that check, so you don’t show your ID again.</Body>
        </View>
        <View style={{ borderWidth: 1, borderColor: '#B6C3D0', borderRadius: 7, padding: short ? 14 : 18, gap: short ? 10 : 15 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Mark name="accounts" size={45} />
            <View style={{ flex: 1, gap: 3 }}>
              <Txt style={type(18, 23, 700, ink)}>Trump Accounts will send</Txt>
              <Txt style={type(14, 19, 400, gray)}>Department of the Treasury · one time</Txt>
            </View>
          </View>
          <View style={{ borderTopWidth: 1, borderColor: '#D6D7D9' }}>
            {rows.map(([label, value]) => (
              <View key={label} style={{ flexDirection: 'row', gap: 12, paddingVertical: short ? 7 : 9, borderBottomWidth: 1, borderColor: '#D6D7D9' }}>
                <Txt style={[type(14, 20, 400, gray), { width: 94 }]}>{label}</Txt>
                <Txt style={[type(15, 20, 600, ink), { flex: 1 }]}>{value}</Txt>
              </View>
            ))}
          </View>
          <Action label="Agree and verify" onPress={() => router.push('/vouch-check')} />
          <View style={{ alignItems: 'center', marginBottom: -5 }}>
            <Link label="Verify another way" onPress={() => router.push('/ways')} center />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="lock" size={19} color={blue} />
          <View style={{ flex: 1 }}>
            <Body small>These four things and nothing else. Your ID photo, your selfie and every Social Security number stay with Trump Accounts.</Body>
          </View>
        </View>
        <Link label="Cancel and return to Trump Accounts" onPress={cancelSignIn} center />
      </View>
    </Page>
  );
}
