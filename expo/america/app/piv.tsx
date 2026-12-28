import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { askIssuer, checkPiv, FPKI, PIV_TRUST, readSamplePiv, sampleResponder, SAMPLE_TRUST, type PivResult, type Step } from '../../src/piv';
import { webHttp } from '../../src/piv/revocation';
import { useFeature } from '../../src/store';
import { nfcAvailable, readPivOverNfc } from '../../src/piv/nfc';
import { C } from '../../src/theme';

const STEP: Record<Step, string> = {
  selecting: 'Opening the card',
  identifier: 'Reading the card identifier',
  certificate: 'Reading the certificate',
  challenge: 'Asking the card to sign',
};

/**
 * Checks a PIV card or a CAC the way a badge reader at a federal door does (PKI-CAK, NIST SP 800-116): the card
 * signs a fresh challenge with its Card Authentication key, and that key's certificate is checked up to the Federal
 * PKI. It never asks for the PIN. On a phone with NFC it reads a real card, and what comes back stays on this
 * screen; elsewhere it reads the sample card with the same reader.
 */
export default function Piv() {
  const federal = useFeature('federalCards');
  const [nfc, setNfc] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [result, setResult] = useState<{ check: PivResult; real: boolean; commands: number } | null>(null);
  useEffect(() => {
    nfcAvailable().then(setNfc);
  }, []);

  const real = async () => {
    setFailed(null);
    setResult(null);
    setBusy('Hold the card to the phone');
    try {
      const read = await readPivOverNfc((step) => setBusy(STEP[step]));
      if (federal) setBusy('Asking the issuer');
      const revocation = federal ? await askIssuer(read.certificate, PIV_TRUST, webHttp()) : undefined;
      const check = checkPiv(read, PIV_TRUST, new Date(), { revocation });
      setResult({ check, real: true, commands: read.commands });
      feel(check.ok ? 'success' : 'end', check.ok ? 'success' : 'warning');
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'The card could not be read.');
      feel('end', 'warning');
    }
    setBusy(null);
  };
  const sample = async () => {
    setFailed(null);
    setBusy('Reading the sample card');
    try {
      const { read } = await readSamplePiv((step) => setBusy(STEP[step]));
      const revocation = federal ? await askIssuer(read.certificate, SAMPLE_TRUST, sampleResponder().http, new Date(), false) : undefined;
      setResult({ check: checkPiv(read, SAMPLE_TRUST, new Date(), { revocation }), real: false, commands: read.commands });
      feel('success', 'success');
    } catch {
      setFailed('The sample card could not be read.');
    }
    setBusy(null);
  };

  // Opened with ?read=sample, it reads the sample card straight away.
  const { read: auto } = useLocalSearchParams<{ read?: string }>();
  useEffect(() => {
    if (auto !== 'sample') return;
    const timer = setTimeout(sample, 0);
    return () => clearTimeout(timer);
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = result?.check;
  const lead = failed
    ? 'That did not work. Nothing was read.'
    : check
      ? result.real
        ? 'Read on this phone. Close to forget it.'
        : 'The sample card, read with the real reader.'
      : nfc
        ? 'No PIN needed. Hold the card to the phone.'
        : 'No NFC here, so the sample card stands in.';
  return (
    <Screen
      title="Read a federal ID card"
      nav="close"
      mark={result?.real ? 'Real read, kept on this phone' : undefined}
      lead={lead}
      actions={
        busy ? (
          <Button primary label={busy} busy />
        ) : nfc ? (
          <>
            <Button primary label="Read a PIV or CAC" onPress={real} sound="send" />
            <Button label="Read the sample card" onPress={sample} />
          </>
        ) : (
          <Button primary label="Read the sample card" onPress={sample} sound="send" />
        )
      }>
      <Intro>
        {nfc
          ? `Checks a PIV card or a CAC the way a badge reader at a federal door does. It never asks for the PIN${federal ? '. The card’s issuer is asked whether it was revoked, and nothing is saved.' : ', and nothing is saved or sent.'}`
          : 'The reader a phone would hold to a PIV card or a CAC, held to a sample card instead. It never asks for the PIN.'}
      </Intro>
      {failed ? <Note>{failed}</Note> : null}
      {check ? (
        <>
          <Heading>On the card</Heading>
          <Sheet>
            <Row first minHeight={56} title={check.organization} sub="Issued by" />
            {check.agencyCode ? <Row minHeight={56} title={check.agency ? `${check.agency} · ${check.agencyCode}` : check.agencyCode} sub="Agency code" /> : null}
            {check.cardExpires ? <Row minHeight={56} title={check.cardExpires} sub="Card expires" /> : null}
          </Sheet>
          <Note>The card proves which agency issued it, not who holds it. Its no-PIN certificate carries no name.</Note>
          <Heading>Checks</Heading>
          <Sheet>
            {check.checks.map((c, i) => (
              <Row
                key={c.title}
                first={i === 0}
                minHeight={58}
                title={c.title}
                sub={c.sub}
                right={c.ok === true ? <Status>Yes</Status> : c.ok === false ? <Status color={C.red}>No</Status> : <Status color={C.ink2}>{federal ? 'Not settled' : 'Not checked'}</Status>}
              />
            ))}
          </Sheet>
          <Note>
            {result.real
              ? `${check.ok ? 'Every check that ran passed.' : 'A check failed, so this card should not be accepted.'} Federal PKI certificates as published on ${FPKI.fetched}: ${FPKI.cas.length} CAs, including DoD’s through the Federal Bridge.`
              : `Every check that ran passed, in ${result.commands} commands to the card. The sample card and its CAs are made up for this concept.`}
          </Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
