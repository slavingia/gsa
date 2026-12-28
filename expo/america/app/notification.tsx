import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { FaceCheck } from '../../src/components/face-check';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { Icon, Sheet, Txt } from '../../src/components/ui';
import { read } from '../../src/notify/device';
import { openApp } from '../../src/apps/phone';
import { agency, kind, MARKS, SCREENS } from '../../src/notify/directory';
import { useNotices } from '../../src/notify/inbox';
import { when } from '../../src/notify/model';
import { failNotice, unlockNotice } from '../../src/store';
import { C, type } from '../../src/theme';

function Fact({ icon, children }: { icon: 'check' | 'info' | 'lock' | 'clock'; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start' }}>
      <View style={{ marginTop: 2 }}>
        <Icon name={icon} size={16} sw={2.2} color={icon === 'check' ? C.green : C.ink2} />
      </View>
      <Txt style={[type(13.5, 19, 400, C.ink2), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}

/** One notice. Its words stay sealed until the phone’s face check passes, then this phone’s key opens them. */
export default function NotificationScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const notice = useNotices().find((n) => n.id === id);
  const [checking, setChecking] = useState(true);
  const [now] = useState(Date.now);
  if (!notice || notice.opens) return <Redirect href="/notifications" />;
  const from = agency(notice.agency);
  const name = from?.name ?? 'Login.gov';
  const { body } = notice;
  const locked = !body && !notice.failed;
  const unlock = async () => {
    setChecking(false);
    try {
      const opened = await read(notice);
      unlockNotice(notice.id, opened.body, opened.removed);
    } catch {
      failNotice(notice.id);
    }
  };
  const action = body?.action;
  const act = () => {
    if (!action) return;
    const screen = SCREENS[action.url];
    // The passport is an ID, so its card is in Login.
    if (screen === '/passport') openApp('login', 'passport');
    else if (screen) router.push(screen);
    else Linking.openURL(action.url);
  };
  return (
    <Screen
      title={name}
      nav="back"
      lead={locked ? 'Sealed until this phone unlocks it.' : notice.failed ? 'Nothing was opened.' : 'Only this phone could open this.'}
      scrollLabel="Notification"
      overlay={locked && checking ? <FaceCheck onPassed={unlock} /> : null}
      actions={
        locked ? null : (
          <>
            {action ? <Button primary label={action.label} onPress={act} /> : null}
            <Button label={notice.reported ? 'You reported this' : 'I wasn’t expecting this'} onPress={() => router.push({ pathname: '/notification-report', params: { id: notice.id } })} />
          </>
        )
      }>
      <Sheet mt={10} style={{ padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Mark name={MARKS[notice.agency]} size={44} />
          <View style={{ flex: 1 }}>
            <Txt style={type(16, 21, 700)}>{name}</Txt>
            <Txt style={type(13.5, 18, 400, C.ink2)}>{`${kind(notice.category).title} · ${when(notice.at, now)}`}</Txt>
          </View>
        </View>
        {body ? (
          <View style={{ gap: 8 }}>
            <Txt accessibilityRole="header" aria-level={2} style={type(21, 27, 700)}>{body.title}</Txt>
            <Txt style={type(16, 23, 400, '#2A3344')}>{body.text}</Txt>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Txt accessibilityRole="header" aria-level={2} style={type(21, 27, 700)}>{notice.failed ? 'This couldn’t be opened' : notice.title}</Txt>
            <Txt style={type(16, 23, 400, '#2A3344')}>
              {notice.failed ? `It wasn’t sealed for this phone, or it wasn’t signed by ${name}. Nothing in it was shown.` : 'The rest is sealed. Look at your phone to read it.'}
            </Txt>
          </View>
        )}
        <View style={{ gap: 7, paddingTop: 12, borderTopWidth: 1, borderColor: C.hair }}>
          {body ? <Fact icon="check">{`Signed by ${name} and checked on this phone.`}</Fact> : <Fact icon="lock">Login.gov carried it and could not read it.</Fact>}
          {notice.removed ? <Fact icon="info">{`A link to ${notice.removed} was removed. ${name} can only link to ${from?.domains[0] ?? 'its own site'}.`}</Fact> : null}
          {body && notice.receipt ? <Fact icon="clock">{`${name} is told that you opened this, so it knows whether to mail you.`}</Fact> : null}
          {body && !notice.receipt ? <Fact icon="lock">{`${name} is not told whether you opened this.`}</Fact> : null}
        </View>
      </Sheet>
    </Screen>
  );
}
