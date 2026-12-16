import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { evidenceFrom } from '../../chip/evidence';
import type { Progress } from '../../chip/reader';
import { ChipField } from '../../components/chip-field';
import { Intro, Note, Sheet } from '../../components/ui';
import { feel } from '../../feel';
import { Problem } from '../../idp/parts';
import type { Outcome } from '../handoff';
import { digitalId } from '../device';
import { available, emulated, read } from '../reader';
import { arrival, arrive, server } from '../session';
import { Button, Page } from '../ui';
import { ServerError } from '../wire';

const STEP: Record<Parameters<Progress>[0], string> = {
  opening: 'Opening the chip',
  details: 'Reading the details',
  photo: 'Reading the photo',
  signature: 'Reading the signature',
  copy: 'Checking the chip is not a copy',
  checking: 'Checking the signature',
};

export default function Passport() {
  const [session] = useState(arrival);
  const [reader, setReader] = useState<boolean | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<ServerError | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [wallet, setWallet] = useState(false);

  useEffect(() => {
    if (!session || !server) router.replace('/');
    else {
      available().then(setReader);
      if (session.digitalId) digitalId.available().then(setWallet);
    }
  }, [session]);
  if (!session || !server) return null;
  const to = server;

  const website = () => Linking.openURL(to.origin);
  const ready = emulated || (number.length >= 5 && born.length === 6 && expires.length === 6);

  const go = async () => {
    setFailed(null);
    try {
      setBusy(emulated ? 'Reading the test chip' : 'Hold your passport to the phone');
      const chip = await read(emulated ? null : { documentNumber: number, birthDate: born, expiryDate: expires }, (step, fraction) => setBusy(fraction === undefined ? STEP[step] : `${STEP[step]} · ${Math.round(fraction * 100)}%`));
      setBusy('Sending the result');
      const result = await to.submit(session.uuid, evidenceFrom(chip, session.nonce, session.portrait));
      if (result.verified) arrive(null);
      setOutcome(result);
      feel(result.verified ? 'success' : 'end', result.verified ? 'success' : 'warning');
    } catch (error) {
      setFailed(error instanceof ServerError ? error : new ServerError('chip', error instanceof Error && error.message ? error.message : 'The chip could not be read.'));
      feel('end', 'warning');
    }
    setBusy(null);
  };

  const present = async () => {
    setFailed(null);
    try {
      setBusy('Waiting for your Digital ID');
      const presentation = await digitalId.present(session.nonce);
      setBusy('Sending the result');
      const result = await to.submit(session.uuid, { nonce: session.nonce, digital_id: presentation });
      if (result.verified) arrive(null);
      setOutcome(result);
      feel(result.verified ? 'success' : 'end', result.verified ? 'success' : 'warning');
    } catch (error) {
      setFailed(error instanceof ServerError ? error : new ServerError('wallet', error instanceof Error && error.message ? error.message : 'Your Digital ID was not shared.'));
    }
    setBusy(null);
  };
  const other = wallet ? <Button label={`Use the Digital ID in ${digitalId.wallet} instead`} disabled={!!busy} onPress={present} /> : null;

  if (outcome?.verified) {
    const back = outcome.returnTo;
    return (
      <Page title="Return to your browser" actions={back ? <Button primary label="Open my browser" onPress={() => Linking.openURL(back)} /> : null}>
        <Intro>{outcome.next === 'selfie' ? 'Your passport was read and the server accepted it. Next, the website takes a photo of your face to check the passport is yours.' : 'The server accepted it. The page you started on carries on by itself.'}</Intro>
        <Note>If you started on a computer, go back to it. If you started on this phone, open your browser again.</Note>
        <Note>The app has not kept anything it read.</Note>
      </Page>
    );
  }
  if (outcome) {
    return (
      <Page title="Not accepted" actions={<Button primary label="Go to the website" onPress={website} />}>
        <Intro>{outcome.error}</Intro>
        <Note>You can prove who you are another way on the website.</Note>
      </Page>
    );
  }
  if (reader === false) {
    return (
      <Page
        title="This phone can’t read a chip"
        actions={
          <>
            {other}
            <Button primary label="Go to the website" onPress={website} />
          </>
        }>
        <Problem error={failed} />
        <Intro>Reading a passport needs NFC, and this device has none or has it switched off.</Intro>
        <Note>Nothing was read and nothing was sent. You can prove who you are another way on the website.</Note>
      </Page>
    );
  }
  return (
    <Page
      title="Read your passport"
      actions={
        <>
          <Button primary label={busy ?? (emulated ? 'Read the test chip' : 'Read the chip')} disabled={!ready || !!busy || reader === null} onPress={go} />
          {other}
        </>
      }>
      <Intro>{emulated ? 'The website asked this app to read your passport.' : 'The website asked this app to read your passport. Type three things from the photo page. They are the key that opens the chip.'}</Intro>
      <Problem error={failed} />
      {emulated ? (
        <Note>This is the browser test harness. A browser cannot read a chip, so this reads an emulated test chip with the same reader. A phone build does not contain it.</Note>
      ) : (
        <Sheet mt={16}>
          <ChipField first label="Passport number" hint="As printed" value={number} onChange={setNumber} />
          <ChipField label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
          <ChipField label="Expiry date" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
        </Sheet>
      )}
      <Note>{session.portrait ? 'The app sends the server the chip’s signed details, its signature and the photo in the chip, so the website can check the passport is yours. It does not keep what it reads.' : 'The app sends the server the chip’s signed details and its signature. It does not send the photo, and it does not keep what it reads.'}</Note>
      {wallet && digitalId.acted ? <Note>In this browser harness the Digital ID step is acted: no wallet is asked and nothing is signed.</Note> : null}
    </Page>
  );
}
