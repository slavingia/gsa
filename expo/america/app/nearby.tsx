import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { sampleHolder } from '../../src/mdoc/sample';
import { MDL_DOCTYPE, MDL_NAMESPACE, type ItemsRequest } from '../../src/mdoc/types';
import { verifyDeviceResponse } from '../../src/mdoc/verify';
import { bleAvailable, connectBle } from '../../src/nearby/ble';
import { parseMdocUri, type Engagement } from '../../src/nearby/engagement';
import { StandInHolder } from '../../src/nearby/holder';
import { tapAvailable, tapForEngagement } from '../../src/nearby/nfc';
import { readNearby, type NearbyRead, type Step } from '../../src/nearby/session';
import { useWallet } from '../../src/store';
import { C } from '../../src/theme';

/** What a checkpoint needs: who you are, that you are of age, and that the ID is current. None of it is kept. */
const ASK: [string, string][] = [
  ['given_name', 'Given name'],
  ['family_name', 'Family name'],
  ['birth_date', 'Date of birth'],
  ['age_over_21', 'Over 21'],
  ['portrait', 'Photo'],
  ['issuing_authority', 'Issued by'],
  ['expiry_date', 'Expires'],
];
const REQUEST: ItemsRequest = { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: Object.fromEntries(ASK.map(([id]) => [id, false])) } };
const LABEL = Object.fromEntries(ASK);

const STEP: Record<Step, string> = { connecting: 'Connecting over Bluetooth', asking: 'Asking for the ID', checking: 'Checking the signature' };

function shown(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value instanceof Uint8Array) return `${Math.max(1, Math.round(value.length / 1024))} KB`;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Reads a mobile ID from another phone, the way a checkpoint reader does (ISO/IEC 18013-5): scan the code on that
 * phone, connect over Bluetooth, ask for a few fields, and check what comes back. In a native build it can read a real
 * ID, and what comes back stays on this screen. In a browser it reads a sample phone in the app with the same code.
 */
export default function Nearby() {
  const { personaId } = useWallet();
  const [ble, setBle] = useState<boolean | null>(null);
  const [nfc, setNfc] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [result, setResult] = useState<{ read: NearbyRead; real: boolean } | null>(null);
  const [permission, askPermission] = useCameraPermissions();
  const scanned = useRef(false);
  const camera = Platform.OS !== 'web';
  useEffect(() => {
    bleAvailable().then(setBle);
    tapAvailable().then(setNfc);
  }, []);

  const read = async (from: string | (() => Promise<Engagement>), real: boolean) => {
    setFailed(null);
    setResult(null);
    try {
      const engagement = typeof from === 'string' ? parseMdocUri(from) : await from();
      const done = await readNearby(engagement, () => connectBle(engagement), REQUEST, verifyDeviceResponse, { onStep: (s) => setBusy(STEP[s]) });
      setResult({ read: done, real });
      feel(done.verified.ok ? 'success' : 'nope', done.verified.ok ? 'success' : 'warning');
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'The ID could not be read.');
      feel('end', 'warning');
    }
    setBusy(null);
  };
  const sample = () => {
    setScanning(false);
    setBusy('Scanning the sample code');
    // The sample phone lives in this app: its code is read as a scanned one would be.
    read(new StandInHolder(sampleHolder, personaId).uri, false);
  };
  const tapPhone = () => {
    setScanning(false);
    setBusy('Waiting for a tap');
    read(tapForEngagement, true);
  };
  const scan = async () => {
    setFailed(null);
    setResult(null);
    if (!permission?.granted && !(await askPermission()).granted) {
      setFailed('Allow the camera to scan the code.');
      return;
    }
    scanned.current = false;
    setScanning(true);
  };
  const onScanned = ({ data }: { data: string }) => {
    if (scanned.current) return;
    scanned.current = true;
    setScanning(false);
    if (!/^mdoc:/i.test(data.trim())) {
      setFailed('That code is not a mobile ID.');
      feel('nope', 'warning');
      return;
    }
    setBusy('Code scanned');
    read(data, true);
  };

  // Opened with ?read=sample, it reads the sample phone straight away.
  const { read: auto } = useLocalSearchParams<{ read?: string }>();
  useEffect(() => {
    if (auto !== 'sample') return;
    const timer = setTimeout(sample, 0);
    return () => clearTimeout(timer);
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const real = camera && ble;
  const v = result?.read.verified;
  const lead = failed ? 'That did not work. Nothing was read.' : v ? (result.real ? 'Read on this phone. Close to forget it.' : 'A sample phone, read with the real reader.') : scanning ? 'Point the camera at the code on the other phone.' : real ? 'Scan the code on the phone showing an ID.' : 'No Bluetooth here, so a sample phone stands in.';
  const came = v ? Object.entries(v.elements).flatMap(([ns, els]) => Object.entries(els).map(([id, value]) => ({ key: `${ns}.${id}`, label: LABEL[id] ?? id, value: shown(value) }))) : [];
  return (
    <Screen
      title="Read an ID nearby"
      nav="close"
      mark={result?.real ? 'Real read, kept on this phone' : undefined}
      lead={lead}
      actions={
        busy ? (
          <Button primary label={busy} busy />
        ) : real ? (
          <>
            <Button primary label={scanning ? 'Stop scanning' : 'Scan the code'} onPress={scanning ? () => setScanning(false) : scan} sound="send" />
            <Button label="Read the sample phone" onPress={sample} />
          </>
        ) : (
          <Button primary label="Read the sample phone" onPress={sample} sound="send" />
        )
      }>
      <Intro>{real ? 'Reads a mobile ID from another phone over Bluetooth, as a checkpoint reader does. Nothing is saved or sent anywhere.' : 'The reader a checkpoint would point at a phone, pointed at a sample phone instead.'}</Intro>
      {scanning ? (
        <Sheet>
          <CameraView style={{ height: 300 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScanned} />
        </Sheet>
      ) : null}
      {real && nfc && !busy && !scanning ? (
        <Sheet>
          <Row first minHeight={58} title="Tap the phones together instead" sub="For a phone that hands over by NFC rather than a code" onPress={tapPhone} sound="send" />
        </Sheet>
      ) : null}
      <Heading>Asks for</Heading>
      <Sheet>
        {ASK.map(([id, label], i) => (
          <Row key={id} first={i === 0} minHeight={48} title={label} right={<Status color={C.ink2}>Not kept</Status>} />
        ))}
      </Sheet>
      {failed ? <Note>{failed}</Note> : null}
      {v ? (
        <>
          <Heading>Came back</Heading>
          <Sheet>
            {came.length ? (
              came.map((e, i) => <Row key={e.key} first={i === 0} minHeight={52} title={e.value} sub={e.label} />)
            ) : (
              <Row first minHeight={52} title="Nothing" sub="The answer held no fields" />
            )}
          </Sheet>
          <Heading>Signed by</Heading>
          <Sheet>
            <Row
              first
              minHeight={58}
              title={v.issuer.name || 'Unknown issuer'}
              sub={[v.issuer.state ?? v.issuer.country, v.issuer.trustSource === 'vical' ? 'On AAMVA’s list of issuers' : v.issuer.trustSource === 'state' ? 'Root from the issuer’s own site' : v.issuer.trustSource === 'sample' ? 'The concept’s sample issuer' : 'Not on a list this phone trusts'].filter(Boolean).join(' · ')}
              right={v.issuer.trusted ? <Status>Trusted</Status> : <Status color={C.red}>Not trusted</Status>}
            />
          </Sheet>
          <Heading>Checks</Heading>
          <Sheet>
            <Row first minHeight={58} title="Sent over an encrypted session" sub="Keys agreed with the code on the other phone" right={<Status>Yes</Status>} />
            {v.checks.map((c, i) => (
              <Row key={`${c.name}${i}`} minHeight={58} title={c.name} sub={c.detail} right={c.ok ? <Status>Yes</Status> : <Status color={C.red}>No</Status>} />
            ))}
          </Sheet>
          <Note>{v.ok ? 'Every check passed. The other phone still holds the ID; this one keeps nothing.' : 'A check failed, so this ID should not be accepted.'}</Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
