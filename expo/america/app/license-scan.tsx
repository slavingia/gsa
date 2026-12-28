import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { fullName, isExpired, parseAamva, showDate, type License } from '../../src/barcode/aamva';
import { hasCamera, Scanner, useCamera } from '../../src/barcode/camera';
import { sampleBarcode } from '../../src/barcode/sample';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useWallet } from '../../src/store';
import { C } from '../../src/theme';

/**
 * The barcode on the back of a US or Canadian license, read as a fallback. The barcode is plain text with no
 * signature, so anything read here is what the card claims, not proof of it, and the screen says so.
 *
 * Like the passport chip screen, this one can read something real: in a native build it scans a real license with
 * the camera, and what it reads stays in this screen's state. It is not stored, logged or sent, and the mark at the
 * top says the read is real. In a browser there is no camera, so it reads the sample person's sample barcode.
 */
export default function LicenseScan() {
  const { personaId } = useWallet();
  const camera = useCamera();
  const [scanning, setScanning] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [result, setResult] = useState<{ card: License; real: boolean } | null>(null);
  const sample = sampleBarcode(personaId);

  const read = (text: string, real: boolean) => {
    setScanning(false);
    try {
      setResult({ card: parseAamva(text), real });
      setFailed(null);
      feel('success', 'success');
    } catch (e) {
      setResult(null);
      setFailed(e instanceof Error && e.message ? e.message : 'The barcode could not be read.');
      feel('end', 'warning');
    }
  };
  const scan = async () => {
    setFailed(null);
    setResult(null);
    if (await camera.ask()) setScanning(true);
    else setFailed('The camera is off for this app. Turn it on in Settings to scan a license.');
  };
  const readSample = () => read(sample.text, false);

  // Opened with ?read=sample, it reads the sample barcode straight away.
  const { read: auto } = useLocalSearchParams<{ read?: string }>();
  useEffect(() => {
    if (auto !== 'sample') return;
    const timer = setTimeout(readSample, 0);
    return () => clearTimeout(timer);
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const card = result?.card;
  const expired = card ? isExpired(card) : null;
  const lead = failed
    ? 'That did not work. Nothing was read.'
    : scanning
      ? 'Hold the barcode on the back inside the frame.'
      : card
        ? result.real
          ? 'Read on this phone. Close to forget it.'
          : 'Read, not verified. The barcode is not signed.'
        : hasCamera
          ? 'Point the camera at the back of a license.'
          : 'No camera here, so a sample license stands in.';
  return (
    <Screen
      title="Read a license barcode"
      nav="close"
      mark={result?.real ? 'Real read, kept on this phone' : undefined}
      lead={lead}
      actions={
        scanning ? (
          <Button label="Stop scanning" onPress={() => setScanning(false)} sound="end" />
        ) : hasCamera ? (
          <>
            <Button primary label="Scan a license" onPress={scan} sound="send" />
            <Button label="Read the sample barcode" onPress={readSample} />
          </>
        ) : (
          <Button primary label="Read the sample barcode" onPress={readSample} sound="send" />
        )
      }>
      <Intro>{hasCamera ? 'Reads the barcode on the back of a US or Canadian license with this phone’s camera. Nothing is saved or sent anywhere.' : 'The reader that a phone would point at the back of a license, pointed at a sample barcode instead.'}</Intro>
      {scanning ? (
        <Sheet>
          <Scanner onRead={(text) => read(text, true)} />
        </Sheet>
      ) : null}
      {!hasCamera && !card ? (
        <>
          <Heading>The sample license</Heading>
          <Sheet>
            <Row first minHeight={56} title={sample.holder} sub={`Barcode text, ${sample.text.length} characters`} />
          </Sheet>
        </>
      ) : null}
      {failed ? <Note>{failed}</Note> : null}
      {card ? (
        <>
          <Heading>On the barcode</Heading>
          <Sheet>
            <Row first minHeight={56} title={fullName(card) || 'No name'} sub="Name" />
            <Row minHeight={56} title={`${showDate(card.born)} · ${showDate(card.expires)}`} sub="Born · expires" />
            <Row minHeight={56} title={[card.street, card.street2, [card.city, card.state].filter(Boolean).join(', '), card.postalCode].filter(Boolean).join(', ') || 'Not on the card'} sub="Address" />
            <Row minHeight={56} title={[card.number || 'No number', card.vehicleClass && `Class ${card.vehicleClass}`].filter(Boolean).join(' · ')} sub={card.kind === 'ID' ? 'ID card number' : 'License number · class'} />
            <Row minHeight={56} title={[card.sex, card.eyes && `${card.eyes} eyes`, card.height].filter(Boolean).join(' · ') || 'Not on the card'} sub="Sex · eyes · height" />
          </Sheet>
          <Heading>What it says</Heading>
          <Sheet>
            <Row first minHeight={58} title="Issued by" sub={`AAMVA version ${card.version} · IIN ${card.iin}`} right={<Status color={C.ink}>{card.issuer?.name ?? 'Unknown'}</Status>} />
            <Row minHeight={58} title="REAL ID" sub="From the card’s compliance field" right={card.realId === null ? <Status color={C.ink2}>Not said</Status> : card.realId ? <Status>Yes</Status> : <Status color={C.ink2}>No</Status>} />
            <Row minHeight={58} title="Expired" sub={card.expires ? `Valid through ${showDate(card.expires)}` : 'No expiry date on the card'} right={expired === null ? <Status color={C.ink2}>Not said</Status> : expired ? <Status color={C.red}>Yes</Status> : <Status>No</Status>} />
            <Row minHeight={58} title="Signed by the issuer" sub="Anyone can print a barcode like this" right={<Status color={C.red}>No</Status>} />
          </Sheet>
          <Note>This is read, not verified. The barcode is plain text with no signature, so it shows what the card claims, not that the card is real. A mobile ID or a passport chip is what verifies: each is signed by whoever issued it.</Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
