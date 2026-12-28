// The phone's side of signing in without a text message: a request arrives, the person taps the number the
// sign-in screen is showing, and the phone signs the answer with a key that never leaves it. With no signal the
// same screen shows a code to type instead. `idp/phone.ts` holds the keys; `idp-mock/core.mjs` is the server.
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Tap } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Sheet, Txt } from '../../src/components/ui';
import { IdpError } from '../../src/idp/client';
import { Fact, Problem } from '../../src/idp/parts';
import { answer, device, offlineCode, waiting, type Asked } from '../../src/idp/phone';
import { closeFlow } from '../../src/navigation';
import { C, type } from '../../src/theme';

type Result = { state: 'approved' | 'denied'; next?: string } | null;

export default function Approve() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [result, setResult] = useState<Result>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<IdpError | null>(null);
  const [busy, setBusy] = useState(false);

  const look = useCallback(async () => {
    const mine = await device();
    setReady(!!mine);
    if (!mine) return;
    setCode(await offlineCode());
    try {
      const [first] = await waiting();
      setAsked(first ?? null);
      setError(null);
    } catch (caught) {
      // No signal is not an error here: the code below still works.
      if (!(caught instanceof IdpError) || caught.code !== 'api_unreachable') setError(caught instanceof IdpError ? caught : new IdpError('client_error', 'Something went wrong.'));
    }
  }, []);

  useEffect(() => {
    if (result) return;
    const first = setTimeout(look, 0);
    const timer = setInterval(look, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [look, result]);

  const say = async (decision: 'approve' | 'deny', number = '') => {
    if (!asked || busy) return;
    setBusy(true);
    try {
      setResult(await answer(asked, decision, number));
      setAsked(null);
    } catch (caught) {
      setError(caught instanceof IdpError ? caught : new IdpError('client_error', 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };
  const done = <Button primary label="Done" onPress={() => closeFlow('/idp-account')} />;

  if (result) {
    const yes = result.state === 'approved';
    return (
      <Screen title={yes ? 'You’re signed in' : 'Sign-in stopped'} nav="close" lead={yes ? 'The other screen continues by itself.' : 'Nobody was let in.'} actions={done}>
        <Intro>{yes ? 'This phone signed your answer. No code was typed and no text message was sent.' : result.next ?? 'That sign-in was stopped.'}</Intro>
      </Screen>
    );
  }
  if (asked) {
    return (
      <Screen title="Is this you signing in?" nav="close" lead="Tap the number the sign-in screen shows." actions={<Button label="No, it’s not me" busy={busy} sound="back" onPress={() => say('deny')} />}>
        <Intro>{`Someone is signing in to ${asked.account}. If that is you, tap the number you see there.`}</Intro>
        <Problem error={error} />
        <View accessibilityRole="radiogroup" accessibilityLabel="The number on the sign-in screen" style={{ flexDirection: 'row', gap: 12, marginHorizontal: 20, marginTop: 18 }}>
          {asked.choices.map((n) => (
            <Tap key={n} accessibilityRole="button" accessibilityLabel={`Number ${n}`} onPress={() => say('approve', n)} style={{ flex: 1 }}>
              <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 26, alignItems: 'center' }}>
                <Txt style={type(40, 46, 700)}>{n}</Txt>
              </View>
            </Tap>
          ))}
        </View>
        <Note>A wrong number stops the sign-in. If you did not try to sign in, tap No and change your password.</Note>
      </Screen>
    );
  }
  return (
    <Screen title="Sign-in requests" nav="close" lead={ready ? 'Nothing is waiting.' : 'This phone is not set up yet.'} actions={done}>
      <Intro>{ready ? 'When you sign in somewhere, the request appears here and you tap a number. Nothing is texted to you.' : 'Add the Login app under Sign-in methods in your account, on this phone.'}</Intro>
      <Problem error={error} />
      {ready && code ? (
        <>
          <Heading>With no signal</Heading>
          <Sheet>
            <View accessible accessibilityLabel={`Code ${code.split('').join(' ')}`} style={{ alignItems: 'center', paddingVertical: 18, gap: 2 }}>
              <Txt style={type(15, 20, 400, C.ink2)}>Type this on the sign-in screen</Txt>
              <Txt style={[type(40, 46, 700), { letterSpacing: 4 }]}>{`${code.slice(0, 3)} ${code.slice(3)}`}</Txt>
            </View>
            <Fact label="Type the newest one" value="Changes every 30 seconds" />
            <Fact label="Nothing is sent or received to get it" value="Made on this phone" />
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}
