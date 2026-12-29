import { View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { Mark } from '../../src/components/marks';
import { Action, Body, Close, gray, ink, Masthead, Page, rule, Title } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { confirmSession, endSession, goToWallet, sessionTime, type Session } from '../../src/store';
import { type } from '../../src/theme';

const APPS = {
  irs: { the: 'the IRS', title: 'IRS Individual Online Account' },
  va: { the: 'the VA', title: 'VA health and benefits' },
};

export function Review({ session }: { session: Session }) {
  const short = useShort();
  const { app } = session;
  const { the, title } = APPS[app];
  return (
    <Page title="Review sign-in" enter="notification" header={<Masthead partner={false} right={<Close onPress={goToWallet} />} />}>
      <View style={{ paddingHorizontal: 23, paddingTop: short ? 23 : 45, paddingBottom: 25, gap: short ? 16 : 24 }}>
        <View style={{ alignItems: 'center', gap: short ? 13 : 20 }}>
          <Mark name={app} size={short ? 62 : 76} />
          <Title center>Was this you?</Title>
          <Body center>{`Login with America was just used to sign you in to ${the}.`}</Body>
        </View>
        <View style={{ paddingHorizontal: 16, paddingVertical: 15, gap: 7, borderRadius: 7, borderWidth: 1, borderColor: rule('#C6CBD2') }}>
          <Txt style={type(17, 23, 700, ink)}>{title}</Txt>
          <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
            <Icon name="clock" size={17} color={gray} />
            <Txt style={type(15, 21, 400, gray)}>This device · Today at {sessionTime(session.started)}</Txt>
          </View>
        </View>
        <Body small center>If you don’t recognize this sign-in, sign them out right away.</Body>
        <View style={{ gap: 12 }}>
          <Action label="Yes, it was me" onPress={() => { confirmSession(session.id); openApp(app); }} />
          <Action label="No, sign them out" outline danger onPress={() => { endSession(session.id, 'reported'); openApp(app); }} />
        </View>
      </View>
    </Page>
  );
}
