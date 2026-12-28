import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, TextInput, View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Tap } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { Intro, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { addCredential, startPin, tryPin, type PinStart } from '../../src/federal/session';
import { feel } from '../../src/feel';
import { closeFlow } from '../../src/navigation';
import { samplePin } from '../../src/piv';
import { addFederal, useFederal, usePersona } from '../../src/store';
import { C, type } from '../../src/theme';
import { namesOf } from './federal-read';

type Left = { state: 'open'; left: number } | { state: 'blocked' } | { state: 'unknown' };

export default function FederalPin() {
  const person = usePersona();
  const { kind } = useFederal();
  const [start, setStart] = useState<PinStart | 'failed' | null>(null);
  const [tries, setTries] = useState<Left>({ state: 'unknown' });
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let here = true;
    startPin().then(
      (s) => {
        if (!here) return;
        setStart(s);
        if (s.ok) setTries(s.tries.state === 'verified' ? { state: 'unknown' } : s.tries);
      },
      () => here && setStart('failed'),
    );
    const hidden = AppState.addEventListener('change', (to) => {
      if (to !== 'active') setPin('');
    });
    return () => {
      here = false;
      hidden.remove();
      setPin('');
    };
  }, []);

  const without = async () => {
    setBusy(true);
    const added = await addCredential(namesOf(person.name), false).catch(() => null);
    if (added?.ok) {
      addFederal(kind, 1);
      closeFlow();
    } else router.replace('/federal-read');
  };
  const submit = async () => {
    if (busy || !/^\d{6,8}$/.test(pin)) return;
    const entered = pin;
    setPin('');
    setBusy(true);
    setWrong(false);
    setSure(false);
    const answer = await tryPin(entered).catch(() => null);
    if (answer?.ok) {
      const added = await addCredential(namesOf(person.name), true).catch(() => null);
      if (added?.ok) {
        feel('success', 'success');
        addFederal(kind, 2);
        closeFlow();
        return;
      }
      router.replace('/federal-read');
      return;
    }
    setBusy(false);
    if (answer) {
      setTries(answer.blocked ? { state: 'blocked' } : answer.left === undefined ? { state: 'unknown' } : { state: 'open', left: answer.left });
      setWrong(true);
    }
    feel('end', 'warning');
  };

  const unavailable = start === 'failed' || (start !== null && !start.ok);
  const blocked = tries.state === 'blocked';
  const last = tries.state === 'open' && tries.left === 1;
  const stopped = last && !sure;
  const entering = start !== null && !unavailable && !blocked && !stopped;
  const ready = /^\d{6,8}$/.test(pin);
  const lead = unavailable
    ? 'Your card can still be added without it.'
    : blocked
      ? 'Your card can still be added without it.'
      : stopped
        ? 'One more wrong PIN blocks the card.'
        : 'The PIN goes to the card and nowhere else.';
  return (
    <Screen
      title={unavailable ? 'This card needs a reader' : blocked ? 'The card’s PIN is blocked' : 'Enter the card’s PIN'}
      nav="close"
      lead={lead}
      actions={
        entering ? (
          <Button primary label={busy ? 'Asking the card' : 'Unlock the card'} busy={busy} disabled={!ready} onPress={submit} sound="send" />
        ) : start === null ? (
          <Button primary label="Opening the card" busy />
        ) : (
          <>
            <Button primary label="Add without the PIN" busy={busy} onPress={without} sound="send" />
            {stopped ? <Button label="I am sure of the PIN" onPress={() => setSure(true)} /> : null}
          </>
        )
      }>
      {unavailable ? (
        <>
          <Intro>This card needs a reader for its PIN. It does not take a PIN over the air, so plug a card reader into the phone to use one.</Intro>
          <Note>Newer cards can seal the radio link first. This one did not offer to.</Note>
        </>
      ) : blocked ? (
        <>
          <Intro>Too many wrong PINs. Only the agency that issued the card can unblock it.</Intro>
          <Note>The card still proves that it is genuine and has not been revoked.</Note>
        </>
      ) : stopped ? (
        <>
          <Intro>The card says it has 1 try left. After one more wrong PIN it blocks itself, and only the agency that issued it can unblock it.</Intro>
          <Note>If you are not sure of the PIN, stop here. Nothing is ever tried for you.</Note>
        </>
      ) : (
        <>
          <Intro>6 to 8 digits, the same PIN you use at work. It is not kept.</Intro>
          <Sheet mt={14}>
            <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, gap: 2 }}>
              <Txt style={type(13.5, 18, 400, C.ink2)}>Card PIN</Txt>
              <TextInput
                accessibilityLabel="Card PIN"
                value={pin}
                onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 8))}
                editable={!busy}
                secureTextEntry
                maxLength={8}
                keyboardType="number-pad"
                inputMode="numeric"
                autoComplete="off"
                textContentType="none"
                importantForAutofill="no"
                autoCorrect={false}
                spellCheck={false}
                contextMenuHidden
                onSubmitEditing={submit}
                style={[type(22, 28, 600), { paddingVertical: 4, letterSpacing: 6 }]}
              />
            </View>
            <Row
              minHeight={52}
              title="Tries left"
              sub="As the card reports it"
              right={<Status color={tries.state === 'open' && tries.left <= 2 ? C.red : C.ink2}>{tries.state === 'open' ? String(tries.left) : start === null ? '…' : 'Not given'}</Status>}
            />
            <Tap accessibilityRole="button" accessibilityLabel="Fill in the invented PIN" onPress={() => setPin(samplePin(kind))} style={{ minHeight: 48, marginLeft: 16, paddingRight: 16, justifyContent: 'center', borderTopWidth: 1, borderColor: C.hair }}>
              <Txt style={type(15.5, 21, 600, C.blue)}>Fill in the invented PIN</Txt>
            </Tap>
          </Sheet>
          {wrong ? (
            <View accessibilityLiveRegion="polite">
              <Note>{`The card refused that PIN. ${tries.state === 'open' ? `${tries.left} ${tries.left === 1 ? 'try' : 'tries'} left.` : ''}`}</Note>
            </View>
          ) : null}
          <Note>Never type a real PIN here. This card is invented, and so is its PIN.</Note>
        </>
      )}
    </Screen>
  );
}
