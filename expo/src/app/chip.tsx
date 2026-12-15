import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, TextInput, View } from 'react-native';

import { MASTER_LIST, masterListAnchors, readSample, type ChipRead } from '../chip';
import { nfcAvailable, readOverNfc } from '../chip/nfc';
import type { Progress } from '../chip/reader';
import { SAMPLE_KEY } from '../chip/sample';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Intro, Note, Row, Sheet, Status, Txt } from '../components/ui';
import { feel } from '../feel';
import { C, type } from '../theme';

const STEP: Record<Parameters<Progress>[0], string> = {
  opening: 'Opening the chip',
  details: 'Reading the details',
  photo: 'Reading the photo',
  signature: 'Reading the signature',
  copy: 'Checking the chip is not a copy',
  checking: 'Checking the signature',
};

const date = (d: string) => `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 6)}`;

function Field({ label, hint, value, onChange, first, numeric }: { label: string; hint: string; value: string; onChange: (v: string) => void; first?: boolean; numeric?: boolean }) {
  return (
    <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 2 }}>
      <Txt style={type(13.5, 18, 400, C.ink2)}>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(v) => onChange(v.toUpperCase().replace(numeric ? /[^0-9]/g : /[^A-Z0-9]/g, ''))}
        placeholder={hint}
        placeholderTextColor="#A7AFBD"
        autoCapitalize="characters"
        autoCorrect={false}
        keyboardType={numeric ? 'number-pad' : 'default'}
        maxLength={numeric ? 6 : 9}
        style={[type(17, 22, 600), { paddingVertical: 2, letterSpacing: 1 }]}
      />
    </View>
  );
}

/**
 * The reader on its own, outside the story. On a phone with NFC it reads a real passport: the three things asked
 * for are printed on the photo page and are the key to the chip, and what comes back stays on this screen. Where
 * there is no NFC, as in a browser or a simulator, it reads the sample chip with the same reader.
 *
 * This is the one screen that types anything, and the one screen that can show something real, so its mark says so.
 */
export default function Chip() {
  const [nfc, setNfc] = useState<boolean | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [result, setResult] = useState<{ read: ChipRead; real: boolean; encrypted?: number } | null>(null);
  useEffect(() => {
    nfcAvailable().then(setNfc);
  }, []);
  const ready = number.length >= 5 && born.length === 6 && expires.length === 6;

  const real = async () => {
    setFailed(null);
    setResult(null);
    setBusy('Hold the passport to the phone');
    try {
      const read = await readOverNfc({ documentNumber: number, birthDate: born, expiryDate: expires }, masterListAnchors(), (step, fraction) => setBusy(fraction === undefined ? STEP[step] : `${STEP[step]} · ${Math.round(fraction * 100)}%`));
      setResult({ read, real: true });
      feel('success', 'success');
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'The chip could not be read.');
      feel('end', 'warning');
    }
    setBusy(null);
  };
  const sample = async () => {
    setFailed(null);
    setBusy('Reading the sample chip');
    try {
      const read = await readSample();
      setResult({ read, real: false, encrypted: read.encrypted });
      feel('success', 'success');
    } catch {
      setFailed('The sample chip could not be read.');
    }
    setBusy(null);
  };

  // Opened with ?read=sample, it reads the sample chip straight away.
  const { read: auto } = useLocalSearchParams<{ read?: string }>();
  useEffect(() => {
    if (auto !== 'sample') return;
    const timer = setTimeout(sample, 0);
    return () => clearTimeout(timer);
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const read = result?.read;
  const p = read?.passive;
  const vouch = p?.vouchedBy;
  // A real read whose country is in the master list, so a missing link means something.
  const listed = !!p && masterListAnchors().some((a) => a.country === p.issuingCountry);
  const lead = failed ? 'That did not work. Nothing was read.' : read ? (result.real ? 'Read on this phone. Close to forget it.' : 'The sample chip, read with the real reader.') : nfc ? 'What you type is the key to the chip.' : 'No NFC here, so the sample chip stands in.';
  return (
    <Screen
      title="Read a passport chip"
      nav="close"
      mark={result?.real ? 'Real read, kept on this phone' : undefined}
      lead={lead}
      actions={
        busy ? (
          <Button primary label={busy} busy />
        ) : nfc ? (
          <>
            <Button primary label="Read my passport" disabled={!ready} onPress={real} sound="send" />
            <Button label="Read the sample chip" onPress={sample} />
          </>
        ) : (
          <Button primary label="Read the sample chip" onPress={sample} sound="send" />
        )
      }>
      <Intro>{nfc ? 'Reads the chip in a passport with this phone’s NFC. Nothing is saved or sent anywhere.' : 'The reader that a phone would point at a passport, pointed at a sample chip instead.'}</Intro>
      {nfc ? (
        <>
          <Heading>From the photo page</Heading>
          <Sheet>
            <Field first label="Passport number" hint="As printed" value={number} onChange={setNumber} />
            <Field label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
            <Field label="Date of expiry" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
          </Sheet>
        </>
      ) : (
        <>
          <Heading>From the sample photo page</Heading>
          <Sheet>
            <Row first minHeight={56} title={SAMPLE_KEY.documentNumber} sub="Passport number" />
            <Row minHeight={56} title={`${date(SAMPLE_KEY.birthDate)} · ${date(SAMPLE_KEY.expiryDate)}`} sub="Born · expires" />
          </Sheet>
        </>
      )}
      {failed ? <Note>{failed}</Note> : null}
      {read && p ? (
        <>
          <Heading>On the chip</Heading>
          <Sheet>
            {read.face ? (
              <View style={{ padding: 16, paddingBottom: 6, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <Image accessibilityLabel="The photo stored on the chip" source={{ uri: read.face.uri }} style={{ width: 84, height: 108, borderRadius: 8, backgroundColor: '#E8EDF5' }} />
                <Txt style={[type(13.5, 18, 400, C.ink2), { flex: 1 }]}>{`The photo on the chip, a ${read.face.kind} of ${Math.round(read.faceBytes / 1024)} KB. A face check would match against this.`}</Txt>
              </View>
            ) : null}
            <Row first={!read.face} minHeight={56} title={`${read.mrz.givenNames} ${read.mrz.surname}`} sub="Name" />
            <Row minHeight={56} title={`${read.mrz.issuingState} · ${read.mrz.documentNumber}`} sub="Issued by · number" />
            <Row minHeight={56} title={`${date(read.mrz.birthDate)} · ${date(read.mrz.expiryDate)}`} sub="Born · expires" />
          </Sheet>
          <Heading>Checks</Heading>
          <Sheet>
            <Row
              first
              minHeight={58}
              title={`Opened with ${read.access.method}`}
              sub={`Key from the photo page · ${read.access.detail}${result.encrypted ? ` · ${result.encrypted} encrypted commands` : ''}`}
              right={<Status>Yes</Status>}
            />
            <Row minHeight={58} title="Files are unchanged" sub={`${p.hashes.filter((h) => h.ok).length} of ${p.hashes.filter((h) => h.ok !== null).length} read match the signed list`} right={p.hashesOk ? <Status>Yes</Status> : <Status color={C.red}>No</Status>} />
            <Row
              minHeight={58}
              title="Signature on the chip"
              sub={`${p.signer || 'Document signer'}${p.signerCountry ? `, ${p.signerCountry}` : ''} · ${p.scheme}`}
              right={p.signatureOk ? <Status>Valid</Status> : p.signatureOk === null ? <Status color={C.ink2}>Not checked</Status> : <Status color={C.red}>Invalid</Status>}
            />
            <Row
              minHeight={58}
              title="Signer vouched for by its country"
              sub={
                vouch
                  ? vouch.source === 'sample'
                    ? 'By the sample country certificate'
                    : `By ${vouch.country}’s country certificate, from the ${vouch.source}`
                  : listed
                    ? `No ${p.issuingCountry} country certificate issued this signer`
                    : `The master list has no certificate for ${p.issuingCountry || 'this country'}`
              }
              right={vouch ? <Status>Yes</Status> : listed ? <Status color={C.red}>No</Status> : <Status color={C.ink2}>Not checked</Status>}
            />
          </Sheet>
          <Note>
            {result.real
              ? `Country certificates come from the ${MASTER_LIST.source} of ${MASTER_LIST.issued}, which covers ${MASTER_LIST.countries} countries.`
              : 'The sample signer and country certificate are made up for this concept.'}
          </Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
