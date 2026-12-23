import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { feel, timeline } from '../../feel';
import { useShort } from '../../frame';
import { confirmSession, endSession, goToIRS, reviewSession, sessionTime, type Session } from '../../store';
import { type } from '../../theme';
import { Mark } from '../marks';
import { Tap, useArrival } from '../motion';
import { Icon, Txt } from '../ui';
import { Action, Body, Close, gray, ink, LoginHeader, Page, Title } from './page';

const message = 'Signed in to IRS just now. Was this you?';

export function Notification({ message, onPress, dismiss, top = 8 }: { message: string; onPress: () => void; dismiss: () => void; top?: number }) {
  const short = useShort();
  const [focused, setFocused] = useState(false);
  const focus = { onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
  useEffect(() => {
    if (!focused) return timeline([[10000, dismiss]]);
  }, [dismiss, focused]);
  const arrival = useArrival('rise', 0);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -(top + 118) * (1 - arrival.value) }] }));
  return (
    <Animated.View accessibilityLiveRegion="polite" style={[{ position: 'absolute', zIndex: 30, top, left: 9, right: 9, minHeight: short ? 85 : 95, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F4F6F9', borderWidth: 1, borderColor: '#FFFFFFDD', borderRadius: 24, boxShadow: '0 5px 24px rgba(0,15,35,0.25)' }, slide]}>
      <Tap {...focus} accessibilityRole="button" accessibilityLabel={`Login.gov now ${message}`} onPress={onPress} style={{ flex: 1, padding: 9, paddingRight: 14, marginVertical: -9, marginLeft: -9, flexDirection: 'row', gap: 11, alignItems: 'center' }}>
        <Mark name="login" size={43} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 15.5, lineHeight: 19, fontWeight: '600', color: '#141517' }}>Login.gov{' '}</Text>
            <Text style={{ fontSize: 13, lineHeight: 19, color: '#5E6066' }}>now{' '}</Text>
          </View>
          <Text style={{ fontSize: 15, lineHeight: 19, color: '#17181C' }}>{message}</Text>
        </View>
      </Tap>
      <Tap {...focus} accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={dismiss} style={{ width: 44, height: 44, marginHorizontal: -7, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" size={19} color={gray} />
      </Tap>
    </Animated.View>
  );
}

export function useSignInAlert(session?: Session) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (session?.confirmation !== 'pending') return;
    const elapsed = Date.now() - session.started;
    if (elapsed > 1100) return;
    return timeline([[Math.max(0, 1000 - elapsed), () => { setVisible(true); feel('tick', 'light'); }]]);
  }, [session]);
  return visible && session ? <Notification message={message} onPress={() => reviewSession(session.id)} dismiss={() => setVisible(false)} /> : null;
}

export function Review({ session }: { session: Session }) {
  const short = useShort();
  return (
    <Page title="Review sign-in" enter="notification" header={<LoginHeader partner={false} right={<Close onPress={goToIRS} />} />}>
      <View style={{ paddingHorizontal: 23, paddingTop: short ? 23 : 45, paddingBottom: 25, gap: short ? 16 : 24 }}>
        <View style={{ alignItems: 'center', gap: short ? 13 : 20 }}>
          <Mark name="irs" size={short ? 62 : 76} />
          <Title center>Was this you?</Title>
          <Body center>Your Login.gov account was just used to sign in to the IRS.</Body>
        </View>
        <View style={{ paddingHorizontal: 16, paddingVertical: 15, gap: 7, borderRadius: 7, borderWidth: 1, borderColor: '#C6CBD2' }}>
          <Txt style={type(17, 23, 700, ink)}>IRS Individual Online Account</Txt>
          <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
            <Icon name="clock" size={17} color={gray} />
            <Txt style={type(15, 21, 400, gray)}>This device · Today at {sessionTime(session.started)}</Txt>
          </View>
        </View>
        <Body small center>If you don’t recognize this sign-in, sign them out right away.</Body>
        <View style={{ gap: 12 }}>
          <Action label="Yes, it was me" onPress={() => confirmSession(session.id)} />
          <Action label="No, sign them out" outline danger onPress={() => endSession(session.id, 'reported')} />
        </View>
      </View>
    </Page>
  );
}
