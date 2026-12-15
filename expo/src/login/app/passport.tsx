import { useEffect, useState } from 'react';

import { ChipField } from '../../components/chip-field';
import { Heading, Intro, Note, Sheet } from '../../components/ui';
import { evidenceFrom } from '../../chip/evidence';
import { nfcAvailable, readOverNfc } from '../../chip/nfc';
import type { Progress } from '../../chip/reader';
import { masterListAnchors } from '../../chip/trust';
import { feel } from '../../feel';
import { Fact, Problem } from '../../idp/parts';
import { ServerError } from '../server';
import { server, useSession } from '../session';
import { chipNonce, sendChip, type ChipAnswer } from '../steps';
import { Button, Page } from '../ui';

const STEP: Record<Parameters<Progress>[0], string> = {
  opening: 'Opening the chip',
  details: 'Reading the details',
  photo: 'Reading the photo',
  signature: 'Reading the signature',
  copy: 'Checking the chip is not a copy',
  checking: 'Checking the signature',
};

export default function Passport() {
  const { page } = useSession();
  const [nfc, setNfc] = useState<boolean | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<ServerError | null>(null);
  const [answer, setAnswer] = useState<ChipAnswer | null>(null);

  useEffect(() => {
    nfcAvailable().then(setNfc);
  }, []);
  const ready = number.length >= 5 && born.length === 6 && expires.length === 6;

  const read = async () => {
    if (!server || !page) return;
    setFailed(null);
    try {
      setBusy('Asking the server');
      const nonce = await chipNonce(server, page);
      if (!nonce) throw new ServerError('unavailable', 'This server does not take a passport read.');
      setBusy('Hold your passport to the phone');
      const chip = await readOverNfc({ documentNumber: number, birthDate: born, expiryDate: expires }, masterListAnchors(), (step, fraction) => setBusy(fraction === undefined ? STEP[step] : `${STEP[step]} · ${Math.round(fraction * 100)}%`));
      setBusy('Sending the result');
      const sent = await sendChip(server, page, evidenceFrom(chip, nonce));
      if (!sent.body) throw new ServerError('server', 'The server did not answer.');
      setAnswer(sent.body);
      feel(sent.body.verified ? 'success' : 'end', sent.body.verified ? 'success' : 'warning');
    } catch (error) {
      setFailed(error instanceof ServerError ? error : new ServerError('chip', error instanceof Error && error.message ? error.message : 'The chip could not be read.'));
      feel('end', 'warning');
    }
    setBusy(null);
  };

  if (nfc === false) {
    return (
      <Page title="Read your passport" back>
        <Intro>This device has no reader for a passport chip, so this step cannot be done here.</Intro>
        <Note>It needs a phone with NFC. Nothing was read and nothing was sent.</Note>
      </Page>
    );
  }
  if (answer) {
    return (
      <Page title={answer.verified ? 'Identity proved' : 'Not accepted'} back>
        <Intro>{answer.verified ? 'The server accepted what the chip said.' : (answer.error ?? 'The server did not accept the passport read.')}</Intro>
        {answer.claims ? (
          <>
            <Heading>What the server kept</Heading>
            <Sheet>
              <Fact first label="Name" value={`${answer.claims.given_name} ${answer.claims.family_name}`} />
              <Fact label="Date of birth" value={answer.claims.birthdate} />
              <Fact label="Passport expires" value={answer.claims.document_expires} />
            </Sheet>
          </>
        ) : null}
        {answer.test_mode ? <Note>This is a test server. It did not check the country’s signature itself.</Note> : null}
      </Page>
    );
  }
  return (
    <Page title="Read your passport" back actions={<Button primary label={busy ?? 'Read the chip'} busy={false} disabled={!ready || !!busy || nfc === null} onPress={read} />}>
      <Intro>Type three things from the photo page. They are the key that opens the chip.</Intro>
      <Problem error={failed} />
      <Sheet mt={16}>
        <ChipField first label="Passport number" hint="As printed" value={number} onChange={setNumber} />
        <ChipField label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
        <ChipField label="Expiry date" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
      </Sheet>
      <Note>The app sends the server the chip’s signed details and its signature. It does not send the photo, and it does not keep what it reads.</Note>
    </Page>
  );
}
