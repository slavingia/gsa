import { router } from 'expo-router';
import { View } from 'react-native';

import { endElsewhere, endSession, reviewSession, sessionTime, useWallet, type Elsewhere, type Session } from '../../src/store';
import { C, onDenim, type } from '../../src/theme';
import { openApp } from '../../src/apps/phone';
import { Mark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Heading, Sheet, Txt } from '../../src/components/ui';
import { linkTarget } from '../../src/components/portal/page';

const APPS = {
  irs: { name: 'IRS', title: 'IRS online account' },
  va: { name: 'VA', title: 'VA health and benefits' },
};

function description({ app, confirmation, ended }: Session) {
  if (ended) {
    const action = { reported: 'Reported and signed out', activity: 'Ended in Activity', signout: 'Signed out' };
    return `${action[ended.reason]} at ${sessionTime(ended.at)}`;
  }
  if (confirmation === 'confirmed') return 'You confirmed this sign-in';
  if (confirmation === 'verified') return `Verified name, IAL2 and ${APPS[app].name} account link`;
  return 'Waiting for your confirmation';
}

function SessionRow({ session, first }: { session: Session; first: boolean }) {
  const active = !session.ended;
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: active ? 5 : 14, borderTopWidth: first ? 0 : 1, borderColor: C.hair }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Mark name={session.app} size={37} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: 7, justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Txt style={[type(16, 21, 600), { flex: 1 }]}>{APPS[session.app].title}</Txt>
            <Txt style={type(13, 21, 600, active ? C.green : C.ink2)}>{active ? 'Signed in' : 'Ended'}</Txt>
          </View>
          <Txt style={type(14, 19, 400, C.body)}>This device · {sessionTime(session.started)}</Txt>
          <Txt style={type(13, 18, 400, C.ink2)}>{description(session)}</Txt>
          {active ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
              {session.confirmation === 'pending' ? (
                <Tap accessibilityRole="button" accessibilityLabel="Review sign-in" onPress={() => { reviewSession(session.id); router.navigate('/'); }} style={{ ...linkTarget, minHeight: 44, justifyContent: 'center' }}>
                  <Txt style={type(14, 19, 600, C.blue)}>Review sign-in</Txt>
                </Tap>
              ) : null}
              <Tap accessibilityRole="button" accessibilityLabel={`End session at ${APPS[session.app].name}`} sound="end" hap="warning" onPress={() => endSession(session.id, 'activity')} style={{ ...linkTarget, minHeight: 44, justifyContent: 'center' }}>
                <Txt style={type(14, 19, 600, C.red)}>End session</Txt>
              </Tap>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** A session in a browser on another device: which one, how it was signed in, and the one way to end it from here. */
function ElsewhereRow({ session, first }: { session: Elsewhere; first: boolean }) {
  const active = !session.ended;
  const how = session.ended ? `${session.ended.reason === 'activity' ? 'Ended in Activity' : 'Signed out on the computer'} at ${sessionTime(session.ended.at)}`
    : session.how === 'phone' ? 'You approved it on this phone' : 'Signed in with the passkey on that computer';
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: active ? 5 : 14, borderTopWidth: first ? 0 : 1, borderColor: C.hair }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Mark name="irs" size={37} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: 7, justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Txt style={[type(16, 21, 600), { flex: 1 }]}>IRS online account</Txt>
            <Txt style={type(13, 21, 600, active ? C.green : C.ink2)}>{active ? 'Signed in' : 'Ended'}</Txt>
          </View>
          <Txt style={type(14, 19, 400, C.body)}>{session.browser} · {sessionTime(session.started)}</Txt>
          <Txt style={type(13, 18, 400, C.ink2)}>{how}</Txt>
          {active ? (
            <Tap accessibilityRole="button" accessibilityLabel={`End session on ${session.browser}`} sound="end" hap="warning" onPress={() => endElsewhere(session.id, 'activity')} style={{ ...linkTarget, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Txt style={type(14, 19, 600, C.red)}>End session</Txt>
            </Tap>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function Sessions() {
  const { sessions, elsewhere } = useWallet();
  if (!sessions.length && !elsewhere.length) return null;
  // The button opens the app that was signed in to last.
  const latest = sessions[0]?.app ?? 'irs';
  return (
    <>
      <Heading mt={14} right={sessions.length ? (
        <Tap accessibilityRole="button" accessibilityLabel={`Open ${APPS[latest].name}`} onPress={() => openApp(latest)} style={{ minHeight: 44, marginTop: -10, marginBottom: -5, paddingHorizontal: 8, justifyContent: 'center' }}>
          <Txt style={[type(14, 20, 600, '#FFFFFF'), onDenim]}>{`Open ${APPS[latest].name}`}</Txt>
        </Tap>
      ) : undefined}>Sign-ins</Heading>
      <Sheet>
        {elsewhere.map((session, index) => <ElsewhereRow key={session.id} session={session} first={index === 0} />)}
        {sessions.map((session, index) => <SessionRow key={session.id} session={session} first={index === 0 && !elsewhere.length} />)}
      </Sheet>
    </>
  );
}
