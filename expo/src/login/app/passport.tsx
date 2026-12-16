import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { activeChallenge, evidenceFrom } from '../../chip/evidence';
import type { ChipRead, Progress } from '../../chip/reader';
import { ChipField } from '../../components/chip-field';
import { Sheet } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useShort } from '../../frame';
import type { Outcome } from '../handoff';
import { available, emulated, explain, openSettings, read, type Reader } from '../reader';
import { arrival, arrive, renewed, server, spend } from '../session';
import { Booklet, Button, Screen } from '../ui';
import { ServerError } from '../wire';

type Step = Parameters<Progress>[0];

const STEP: Record<Step, string> = {
  opening: 'Opening the chip',
  details: 'Reading the details',
  photo: 'Reading the photo',
  signature: 'Reading the signature',
  copy: 'Checking it is not a copy',
  checking: 'Checking the signature',
};

const SPAN: Record<Step, [number, number]> = {
  opening: [0.04, 0.16],
  details: [0.16, 0.3],
  photo: [0.3, 0.62],
  signature: [0.62, 0.72],
  copy: [0.72, 0.8],
  checking: [0.8, 0.88],
};

function forget(chip: ChipRead) {
  chip.raw.sod.fill(0);
  chip.raw.activeSignature?.fill(0);
  for (const file of Object.values(chip.raw.files)) file.fill(0);
}

export default function Passport() {
  const [session] = useState(arrival);
  const short = useShort();
  const [reader, setReader] = useState<Reader | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<{ line: string; progress: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [away, setAway] = useState(false);
  const reading = useRef(false);

  useEffect(() => {
    if (!session || !server) router.replace('/');
    else available().then(setReader);
  }, [session]);
  useEffect(() => {
    const watching = AppState.addEventListener('change', (state) => {
      setAway(state !== 'active' && !reading.current);
      if (state === 'active') available().then(setReader);
    });
    return () => watching.remove();
  }, []);
  if (!session || !server) return null;
  const to = server;

  const website = <Button label="Go to the website" onPress={() => Linking.openURL(to.origin)} />;
  const filled = emulated || (number.length >= 5 && born.length === 6 && expires.length === 6);

  const go = async () => {
    setFailed(null);
    let chip: ChipRead | null = null;
    try {
      setBusy({ line: 'Getting ready', progress: 0.01 });
      const live = await renewed();
      if (!live) throw new ServerError('expired', 'This link has expired. Go back to the website and ask for a new one.');
      setBusy({ line: emulated ? 'Reading the test chip' : 'Hold your passport to the phone', progress: 0.02 });
      reading.current = true;
      chip = await read(emulated ? null : { documentNumber: number, birthDate: born, expiryDate: expires }, (step, fraction) => {
        const [from, until] = SPAN[step];
        setBusy({ line: STEP[step], progress: from + (until - from) * (fraction ?? 0) });
      }, on('boundActiveAuthentication') ? { activeChallenge: activeChallenge(live.nonce) } : undefined);
      reading.current = false;
      setBusy({ line: 'Sending', progress: 0.94 });
      spend();
      const result = await to.submit(live.uuid, evidenceFrom(chip, live.nonce, live.portrait));
      if (result.verified) {
        arrive(null);
        setNumber('');
        setBorn('');
        setExpires('');
      }
      setOutcome(result);
      if (!result.verified) feel('end', 'warning');
    } catch (error) {
      const said = error instanceof ServerError ? error.message : explain(error);
      setFailed(said);
      if (said) feel('end', 'warning');
    }
    reading.current = false;
    if (chip) forget(chip);
    setBusy(null);
  };

  const size = short ? 170 : 220;
  if (outcome?.verified) {
    return (
      <Screen title="Return to your browser" line={outcome.next === 'selfie' ? 'Next: a photo of your face.' : 'Sent. Nothing was kept.'}>
        <Booklet width={size} progress={1} stamped />
      </Screen>
    );
  }
  if (outcome) {
    return (
      <Screen title="Not accepted" alert={outcome.error} action={website}>
        <Booklet width={size} />
      </Screen>
    );
  }
  if (reader === 'none') {
    return (
      <Screen title="No chip reader" line="This phone can’t read a passport chip." action={website}>
        <Booklet width={size} />
      </Screen>
    );
  }
  if (reader === 'off') {
    return (
      <Screen title="NFC is off" line="Turn on NFC, then come back." action={<Button label="Open settings" onPress={openSettings} />}>
        <Booklet width={size} />
      </Screen>
    );
  }
  const typing = !emulated && !busy && !away;
  return (
    <Screen
      title="Scan your passport"
      line={busy ? busy.line : emulated ? 'Browser harness: an emulated test chip.' : 'Type three things from the photo page.'}
      alert={busy ? null : failed}
      action={busy ? null : <Button label={failed ? 'Try again' : emulated ? 'Read the test chip' : 'Read the chip'} disabled={!filled || reader === null} onPress={go} />}>
      <Booklet width={typing ? size - 80 : size} progress={busy?.progress ?? 0} reading={!!busy} />
      {typing ? (
        <View style={{ alignSelf: 'stretch', marginHorizontal: -28 }}>
          <Sheet mt={short ? 10 : 18}>
            <ChipField first label="Passport number" hint="As printed" value={number} onChange={setNumber} />
            <ChipField label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
            <ChipField label="Expiry date" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
          </Sheet>
        </View>
      ) : null}
    </Screen>
  );
}
