import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { Header } from '../../src/components/agency';
import { Connection } from '../../src/components/connect';
import { Action, Body, gray, ink, Page, Title } from '../../src/components/portal/page';
import { Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { is32Bytes, program } from '../../src/proof/income';
import { signIncome } from '../../src/proof/income-app';
import { offer } from '../../src/sealing';
import { usePersona, useWallet } from '../../src/store';
import { type } from '../../src/theme';
import { Approval } from '../../src/verifier/optics';

/** America asked one yes-or-no question about income. The person sees the answer here first, and the amount stays here. */
export default function Income() {
  const { nonce } = useLocalSearchParams<{ nonce?: string }>();
  const { files } = useWallet();
  const person = usePersona();
  const short = useShort();
  const [face, setFace] = useState(false);
  const record = offer('agi', person, files);
  if (!is32Bytes(nonce) || !record) return <Redirect href="/" />;
  const under = record.amount < program.limit;
  const joint = record.status === 'joint';
  const back = (params: Record<string, string>) => {
    router.replace('/');
    openApp('america', 'income', params);
  };
  const rows = [['$46,771 or less in 2025?', under ? 'Yes' : 'No'], ['Return type', joint ? 'Joint' : 'Single']];
  return (
    <Page title="Income question" header={<Header agency="irs" />}>
      {face ? <Approval onPassed={() => { setFace(false); back(signIncome(nonce!, under, joint ? 'joint' : 'single')); }} onCancel={() => setFace(false)} /> : null}
      <View style={{ padding: 20, paddingTop: short ? 20 : 30, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: short ? 12 : 18 }}>
          <Connection from="america" to="irs" size={short ? 56 : 72} label="America is asking the IRS" />
          <Title center>Send this answer to America?</Title>
          <Body center>{`${person.first}, America asked for ${program.purpose}. This is all it gets.`}</Body>
        </View>
        <View accessibilityRole="list" style={{ borderWidth: 1, borderColor: '#D6D7D9', borderRadius: 6 }}>
          {rows.map(([label, value], i) => (
            <View key={label} accessibilityRole="listitem" style={{ flexDirection: 'row', gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderColor: '#D6D7D9' }}>
              <Txt style={[type(16, 21, 600, ink), { flex: 1 }]}>{label}</Txt>
              <Txt style={type(17, 21, 700, ink)}>{value}</Txt>
            </View>
          ))}
        </View>
        <Txt style={type(14, 20, 500, gray)}>Your income amount stays with the IRS. The IRS isn’t told where you show the answer.</Txt>
        <Action label="Send with Face ID" onPress={() => setFace(true)} busy={face} />
        <Action outline label="Don’t send" onPress={() => back({ nonce: nonce!, status: 'declined' })} />
      </View>
    </Page>
  );
}
