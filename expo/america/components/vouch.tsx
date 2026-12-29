import { router } from 'expo-router';
import { View } from 'react-native';

import { displayDate } from '../../src/data';
import { useShort } from '../../src/frame';
import { look } from '../../src/look';
import { sample } from '../../src/proof/vouch.json';
import { cancelSignIn } from '../../src/store';
import { type } from '../../src/theme';
import { Connection } from '../../src/components/connect';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { Action, Body, box, edge, gray, ink, Link, Masthead, Page, Title } from '../../src/components/portal/page';

/**
 * America's side of the hand-off from the Trump Accounts app. Treasury has already checked this person's ID, so
 * Login with America offers to accept that check instead of running its own. The rows are read from the statement Treasury
 * signed, so what the person agrees to is exactly what the next screen checks. Nothing is accepted until then,
 * and the usual ways to verify stay one tap away.
 */
export function Vouch() {
  const short = useShort();
  const { fields } = sample;
  const rows = [
    ['Your name', `${fields.given_name} ${fields.family_name}`],
    ['Date of birth', displayDate(fields.birth_date)],
    ['ID check', `${fields.evidence} · today`],
    ['Account', `${fields.child_given_name} ${fields.child_family_name}’s Trump Account, which you manage`],
  ];
  const account = (
    <Tap accessibilityRole="button" accessibilityLabel="Account and settings" onPress={() => router.push('/account')}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F1FA' }}>
      <Icon name="gear" size={22} color="#153E75" />
    </Tap>
  );
  return (
    <Page title="Use Treasury’s ID check" header={<Masthead right={account} />}>
      <View style={{ paddingHorizontal: 22, paddingTop: short ? 16 : 26, paddingBottom: 15, gap: short ? 12 : 16 }}>
        <View style={{ alignItems: 'center', gap: short ? 10 : 14 }}>
          <Connection from="accounts" to="america" size={short ? 56 : 72} dark={look().night} label="Trump Accounts is offering America its ID check" />
          <Title center>Use Treasury’s ID check?</Title>
          <Body center>Trump Accounts has already checked your ID. America can accept that check, so you don’t show it again.</Body>
        </View>
        <View style={box}>
          {rows.map(([label, value], i) => (
            <View key={label} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: short ? 8 : 10, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
              <Txt style={[type(15, 21, 400, gray), { width: 92 }]}>{label}</Txt>
              <Txt style={[type(15, 21, 600, ink), { flex: 1 }]}>{value}</Txt>
            </View>
          ))}
        </View>
        <Body small center>Sent one time. Your ID photo, your selfie and every Social Security number stay with Trump Accounts.</Body>
        <View style={{ gap: 10 }}>
          <Action label="Agree and verify" onPress={() => router.push('/vouch-check')} />
          <Action outline label="Verify another way" onPress={() => router.push('/ways')} />
        </View>
        <Link label="Cancel and return to Trump Accounts" onPress={cancelSignIn} center />
      </View>
    </Page>
  );
}
