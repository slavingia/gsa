import { router } from 'expo-router';
import { View } from 'react-native';

import { endSession, reviewSession, sessionTime, useWallet, type Session } from '../../src/store';
import { C, onDenim, type } from '../../src/theme';
import { openApp } from '../../src/apps/phone';
import { Mark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Heading, Sheet, Txt } from '../../src/components/ui';
import { linkTarget } from '../../src/components/portal/page';

function description({ confirmation, ended }: Session) {
  if (ended) {
    const action = { reported: 'Reported and signed out', activity: 'Ended in Activity', signout: 'Signed out' };
    return `${action[ended.reason]} at ${sessionTime(ended.at)}`;
  }
  if (confirmation === 'confirmed') return 'You confirmed this sign-in';
  if (confirmation === 'verified') return 'Verified name, IAL2 and IRS account link';
  return 'Waiting for your confirmation';
}

function SessionRow({ session, first }: { session: Session; first: boolean }) {
  const active = !session.ended;
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: active ? 5 : 14, borderTopWidth: first ? 0 : 1, borderColor: C.hair }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Mark name="irs" size={37} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: 7, justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Txt style={[type(16, 21, 600), { flex: 1 }]}>IRS online account</Txt>
            <Txt style={type(13, 21, 600, active ? C.green : C.ink2)}>{active ? 'Signed in' : 'Ended'}</Txt>
          </View>
          <Txt style={type(14, 19, 400, '#3A4354')}>This device · {sessionTime(session.started)}</Txt>
          <Txt style={type(13, 18, 400, C.ink2)}>{description(session)}</Txt>
          {active ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
              {session.confirmation === 'pending' ? (
                <Tap accessibilityRole="button" accessibilityLabel="Review sign-in" onPress={() => { reviewSession(session.id); router.navigate('/'); }} style={{ ...linkTarget, minHeight: 44, justifyContent: 'center' }}>
                  <Txt style={type(14, 19, 600, C.blue)}>Review sign-in</Txt>
                </Tap>
              ) : null}
              <Tap accessibilityRole="button" accessibilityLabel="End session at IRS" sound="end" hap="warning" onPress={() => endSession(session.id, 'activity')} style={{ ...linkTarget, minHeight: 44, justifyContent: 'center' }}>
                <Txt style={type(14, 19, 600, C.red)}>End session</Txt>
              </Tap>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function Sessions() {
  const { sessions } = useWallet();
  if (!sessions.length) return null;
  return (
    <>
      <Heading mt={14} right={
        <Tap accessibilityRole="button" accessibilityLabel="Open IRS" onPress={() => openApp('irs')} style={{ minHeight: 44, marginTop: -10, marginBottom: -5, paddingHorizontal: 8, justifyContent: 'center' }}>
          <Txt style={[type(14, 20, 600, '#FFFFFF'), onDenim]}>Open IRS</Txt>
        </Tap>
      }>Sign-ins</Heading>
      <Sheet>
        {sessions.map((session, index) => <SessionRow key={session.id} session={session} first={index === 0} />)}
      </Sheet>
    </>
  );
}
