import { router } from 'expo-router';
import { View } from 'react-native';

import { useShort } from '../frame';
import { goToIRS, usePersona } from '../store';
import { type } from '../theme';
import { Mark, StateTile } from './marks';
import { Tap } from './motion';
import { Action, blue, Body, gray, ink, Link, LoginHeader, Page, Title } from './portal/page';
import { Icon, Txt } from './ui';

export function Start() {
  const person = usePersona();
  const utah = person.id === 'jordan';
  const short = useShort();
  const account = (
    <Tap accessibilityRole="button" accessibilityLabel={`Account and settings, ${person.initials}`} onPress={() => router.push('/account')}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F1FA' }}>
      <Txt style={type(15, 20, 700, '#153E75')}>{person.initials}</Txt>
    </Tap>
  );
  return (
    <Page title="Verify your identity" header={<LoginHeader right={account} />}>
      <View style={{ paddingHorizontal: 22, paddingTop: short ? 18 : 32, paddingBottom: 15, gap: short ? 12 : 20 }}>
        <View style={{ gap: 10 }}>
          <Title>Verify your identity</Title>
          <Body>Before you can access your IRS account, we need to make sure it’s you.</Body>
        </View>
        <View style={{ borderWidth: 1, borderColor: '#B6C3D0', borderRadius: 7, padding: short ? 14 : 18, gap: short ? 10 : 15 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            {utah ? <StateTile size={45} /> : <Mark name="state" size={45} />}
            <View style={{ flex: 1, gap: 3 }}>
              <Txt style={type(18, 23, 700, ink)}>{utah ? 'Utah digital identity' : 'U.S. passport'}</Txt>
              <Txt style={type(14, 19, 400, gray)}>{utah ? 'Endorsed by Utah · in your phone’s wallet' : 'Department of State'}</Txt>
            </View>
          </View>
          <Body>{utah ? 'Present it from the wallet on your phone. No selfie or photo of your ID.' : 'North Carolina doesn’t issue mobile IDs yet. Your passport has your current name.'}</Body>
          <Action label={utah ? 'Use Utah digital identity' : 'Use passport chip'} onPress={() => router.push(utah ? '/verify' : '/alternative?method=passport')} />
          <View style={{ alignItems: 'center', marginBottom: -5 }}>
            <Link label="Other ways to verify" onPress={() => router.push('/ways')} center />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="lock" size={19} color={blue} />
          <View style={{ flex: 1 }}>
            <Body small>{utah ? 'We ask only for what this sign-in needs. The IRS gets your verified name and an identifier for your account. It won’t see your ID.' : 'The IRS gets your verified name and an identifier for your account. It won’t see your ID or selfie.'}</Body>
          </View>
        </View>
        <Link label="Cancel and return to IRS" onPress={goToIRS} center />
      </View>
    </Page>
  );
}
