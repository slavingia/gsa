import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { activeChallenge, evidenceFrom } from '../../chip/evidence';
import type { Progress } from '../../chip/reader';
import { ChipField } from '../../components/chip-field';
import { Sheet } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useShort } from '../../frame';
import type { Outcome } from '../handoff';
import { available, emulated, read } from '../reader';
import { arrival, arrive, carrying, server } from '../session';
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

export default function Passport() {
  const [session] = useState(arrival);
  const [carried] = useState(carrying);
  const short = useShort();
  const [reader, setReader] = useState<boolean | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<{ line: string; progress: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    if (!session || !server) router.replace('/');
    else available().then(setReader);
  }, [session]);
  if (!session || !server) return null;
  const to = server;

  const website = <Button label="Go to the website" onPress={() => Linking.openURL(to.origin)} />;
  const filled = emulated || (number.length >= 5 && born.length === 6 && expires.length === 6);
  const shared = carried && 'presentation' in carried ? carried : null;

  const go = async () => {
    setFailed(null);
    try {
      setBusy({ line: emulated ? 'Reading the test chip' : 'Hold your passport to the phone', progress: 0.02 });
      const chip = await read(emulated ? null : { documentNumber: number, birthDate: born, expiryDate: expires }, (step, fraction) => {
        const [from, until] = SPAN[step];
        setBusy({ line: STEP[step], progress: from + (until - from) * (fraction ?? 0) });
      }, on('boundActiveAuthentication') ? { activeChallenge: activeChallenge(session.nonce) } : undefined);
      setBusy({ line: 'Sending', progress: 0.94 });
      const result = await to.submit(session.uuid, { ...evidenceFrom(chip, session.nonce, session.portrait), ...(shared ? { digital_id: shared.presentation } : {}) });
      if (result.verified) arrive(null);
      setOutcome(result);
      if (!result.verified) feel('end', 'warning');
    } catch (error) {
      setFailed(error instanceof ServerError ? error.message : error instanceof Error && error.message ? error.message : 'The chip could not be read. Try again.');
      feel('end', 'warning');
    }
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
  if (reader === false) {
    return (
      <Screen title="No chip reader" line="This phone can’t read a passport chip." action={website}>
        <Booklet width={size} />
      </Screen>
    );
  }
  const hint = shared
    ? shared.acted ? `Acted. ${shared.added}; no wallet was asked.` : `${shared.added}. Now the passport.`
    : carried && 'unavailable' in carried ? carried.unavailable
    : emulated ? 'Browser harness: an emulated test chip.' : 'Type three things from the photo page.';
  return (
    <Screen
      title="Scan your passport"
      line={busy ? busy.line : hint}
      alert={busy ? null : failed}
      action={busy ? null : <Button label={failed ? 'Try again' : emulated ? 'Read the test chip' : 'Read the chip'} disabled={!filled || reader === null} onPress={go} />}>
      <Booklet width={emulated ? size : size - 80} progress={busy?.progress ?? 0} reading={!!busy} />
      {emulated ? null : (
        <View style={{ alignSelf: 'stretch', marginHorizontal: -28 }}>
          <Sheet mt={short ? 10 : 18}>
            <ChipField first label="Passport number" hint="As printed" value={number} onChange={setNumber} />
            <ChipField label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
            <ChipField label="Expiry date" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
          </Sheet>
        </View>
      )}
    </Screen>
  );
}
