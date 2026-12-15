import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, TextInput, View } from 'react-native';

import { MASTER_LIST, masterListAnchors, readSample, readSampleCard, type ChipKey, type ChipRead } from '../chip';
import { nfcAvailable, readOverNfc } from '../chip/nfc';
import { proofing } from '../chip/proofing';
import { forget, recall, remember } from '../chip/remember';
import type { Progress } from '../chip/reader';
import { SAMPLE_CARD, SAMPLE_KEY } from '../chip/sample';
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

const KIND = { TD1: 'Card', TD2: 'Card', TD3: 'Passport' };
const MAPPING = { generic: 'generic mapping', integrated: 'integrated mapping', 'chip authentication': 'Chip Authentication mapping' };
const day = (d: Date) => d.toISOString().slice(0, 10);

/** How the chip was opened, in a sentence: the protocol, then how the nonce was mapped and what the key was agreed on. */
function opening(access: ChipRead['access']): string {
  if (access.method === 'BAC') return access.offered.length ? 'Basic Access Control, after PACE failed' : 'Basic Access Control. This chip does not offer PACE';
  const others = access.offered.length - 1;
  return `PACE with the ${MAPPING[access.mapping!]} on ${access.group}${others > 0 ? ` · strongest of ${others + 1} on offer` : ''}`;
}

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
        maxLength={numeric ? 6 : 14}
        style={[type(17, 22, 600), { paddingVertical: 2, letterSpacing: 1 }]}
      />
    </View>
  );
}

/**
 * The reader on its own, outside the story. On a phone with NFC it reads a real passport or card: the three things
 * asked for are printed on the document and are the key to the chip, as is the number on the front of a card, and
 * what comes back stays on this screen. Where there is no NFC, as in a browser or a simulator, it reads a sample
 * passport or a sample identity card with the same reader.
 *
 * This is the one screen that types anything, and the one screen that can show something real, so its mark says so.
 */
export default function Chip() {
  const [nfc, setNfc] = useState<boolean | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [can, setCan] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [result, setResult] = useState<{ read: ChipRead; real: boolean; encrypted?: number } | null>(null);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    nfcAvailable().then(setNfc);
    // Details typed on an earlier visit, kept on this phone, fill the form again.
    recall().then((saved) => {
      if (!saved) return;
      setNumber(saved.number);
      setBorn(saved.born);
      setExpires(saved.expires);
      setKept(true);
    });
  }, []);
  const clear = () => {
    forget();
    setNumber('');
    setBorn('');
    setExpires('');
    setKept(false);
  };
  const zone = number.length >= 5 && born.length === 6 && expires.length === 6;
  const ready = zone || can.length === 6;

  const real = async () => {
    setFailed(null);
    setResult(null);
    setBusy('Hold the document to the phone');
    if (zone) remember({ number, born, expires }).then(() => setKept(true));
    try {
      // The zone opens every chip. The number on the front of a card opens only a chip that speaks PACE.
      const key: ChipKey = zone ? { documentNumber: number, birthDate: born, expiryDate: expires } : { can };
      const read = await readOverNfc(key, masterListAnchors(), (step, fraction) => setBusy(fraction === undefined ? STEP[step] : `${STEP[step]} · ${Math.round(fraction * 100)}%`));
      setResult({ read, real: true });
      feel('success', 'success');
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'The chip could not be read.');
      feel('end', 'warning');
    }
    setBusy(null);
  };
  const sample = async (which: 'passport' | 'card') => {
    setFailed(null);
    setBusy(`Reading the sample ${which}`);
    try {
      const read = await (which === 'card' ? readSampleCard() : readSample());
      setResult({ read, real: false, encrypted: read.encrypted });
      feel('success', 'success');
    } catch {
      setFailed(`The sample ${which} could not be read.`);
    }
    setBusy(null);
  };

  // Opened with ?read=sample or ?read=card, it reads that sample chip straight away.
  const { read: auto } = useLocalSearchParams<{ read?: string }>();
  useEffect(() => {
    if (auto !== 'sample' && auto !== 'card') return;
    const timer = setTimeout(() => sample(auto === 'card' ? 'card' : 'passport'), 0);
    return () => clearTimeout(timer);
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const read = result?.read;
  const p = read?.passive;
  const proof = read ? proofing(read) : null;
  const vouch = p?.vouchedBy;
  // A real read whose country is in the master lists, so a missing link means something.
  const listed = !!p && masterListAnchors().some((a) => a.country === p.issuingCountry);
  const extras = read ? [read.extras.placeOfBirth && `Born in ${read.extras.placeOfBirth}`, read.extras.issuingAuthority && `Issued by ${read.extras.issuingAuthority}`].filter(Boolean).join(' · ') : '';
  const lead = failed ? 'That did not work. Nothing was read.' : read ? (result.real ? 'Read on this phone. Close to forget it.' : 'A sample chip, read with the real reader.') : nfc ? 'What you type is the key to the chip.' : 'No NFC here, so sample chips stand in.';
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
            <Button primary label="Read my document" disabled={!ready} onPress={real} sound="send" />
            <Button label="Read the sample passport" onPress={() => sample('passport')} />
          </>
        ) : (
          <>
            <Button primary label="Read the sample passport" onPress={() => sample('passport')} sound="send" />
            <Button label="Read the sample card" onPress={() => sample('card')} />
          </>
        )
      }>
      <Intro>{nfc ? 'Reads the chip in a passport, identity card or residence permit with this phone’s NFC. The three details you type are kept on this phone for next time. What the chip holds is not saved or sent.' : 'The reader that a phone would point at a passport or an identity card, pointed at sample chips instead.'}</Intro>
      {nfc ? (
        <>
          <Heading>From the photo page, or the back of a card</Heading>
          <Sheet>
            <Field first label="Document number" hint="As printed" value={number} onChange={setNumber} />
            <Field label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
            <Field label="Date of expiry" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
          </Sheet>
          {kept ? (
            <Sheet mt={8}>
              <Row first minHeight={48} title="Forget these details" sub="Removes the three saved from this phone" onPress={clear} sound="end" />
            </Sheet>
          ) : null}
          <Heading>Or the six digits on the front of a card</Heading>
          <Sheet>
            <Field first label="Card access number" hint="Printed near the photo" value={can} onChange={setCan} numeric />
          </Sheet>
        </>
      ) : (
        <>
          <Heading>The keys to the sample chips</Heading>
          <Sheet>
            <Row first minHeight={56} title={`${SAMPLE_KEY.documentNumber} · ${date(SAMPLE_KEY.birthDate)} · ${date(SAMPLE_KEY.expiryDate)}`} sub="Passport: number, born, expires, from the photo page" />
            <Row minHeight={56} title={SAMPLE_CARD.can} sub="Card: the card access number on its front" />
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
            <Row first={!read.face} minHeight={56} title={`${read.mrz.givenNames} ${read.mrz.surname}`} sub={extras || 'Name'} />
            <Row minHeight={56} title={`${read.mrz.issuingState} · ${read.mrz.documentNumber}`} sub={`${KIND[read.mrz.format]} · issued by · number`} />
            <Row minHeight={56} title={`${date(read.mrz.birthDate)} · ${date(read.mrz.expiryDate)}`} sub="Born · expires" />
          </Sheet>
          <Heading>How it was opened</Heading>
          <Sheet>
            <Row
              first
              minHeight={58}
              title={`Opened with ${read.access.method}`}
              sub={`${read.access.password === 'CAN' ? 'Key: the card access number' : 'Key: the document number and dates'}${result.encrypted ? ` · ${result.encrypted} encrypted commands` : ''}`}
              right={<Status>Yes</Status>}
            />
            <Row minHeight={58} title={`Encrypted with ${read.access.cipher}`} sub={opening(read.access)} right={<Status>Yes</Status>} />
          </Sheet>
          <Heading>Is it the original chip?</Heading>
          <Sheet>
            {read.clone.checks.map((check, i) => (
              <Row key={check.method} first={i === 0} minHeight={58} title={check.method} sub={check.detail} right={check.ok ? <Status>Passed</Status> : <Status color={C.red}>Failed</Status>} />
            ))}
            {read.clone.checks.length === 0 ? (
              <Row first minHeight={58} title="No check for a copy" sub="This chip offers none. Its files can be genuine and still sit on a copied chip." right={<Status color={C.ink2}>Not offered</Status>} />
            ) : null}
            {read.clone.terminalAuthentication ? (
              <Row minHeight={58} title="Fingerprints left unread" sub="They need a reader certificate from the issuing country, which this reader does not have." right={<Status color={C.ink2}>Not read</Status>} />
            ) : null}
          </Sheet>
          <Heading>Is it what the country signed?</Heading>
          <Sheet>
            <Row
              first
              minHeight={58}
              title="Files are unchanged"
              sub={`${p.hashes.filter((h) => h.ok).length} of ${p.hashes.filter((h) => h.ok !== null).length} read match the signed list${read.ldsVersion ? ` · data structure ${read.ldsVersion}` : ''}`}
              right={p.hashesOk ? <Status>Yes</Status> : <Status color={C.red}>No</Status>}
            />
            <Row
              minHeight={58}
              title="Signature on the chip"
              sub={`${p.signer || 'Document signer'}${p.signerCountry ? `, ${p.signerCountry}` : ''} · ${p.scheme}`}
              right={p.signatureOk ? <Status>Valid</Status> : p.signatureOk === null ? <Status color={C.ink2}>Not checked</Status> : <Status color={C.red}>Invalid</Status>}
            />
            <Row
              minHeight={58}
              title="Signer’s certificate in date"
              sub={`${day(p.signerValidity.from)} to ${day(p.signerValidity.until)}${p.revocation === 'revoked' ? ' · withdrawn by its country' : p.revocation === 'not revoked' ? ' · not withdrawn' : ' · no revocation list to check'}`}
              right={p.signerValid && p.revocation !== 'revoked' ? <Status>Yes</Status> : <Status color={C.red}>No</Status>}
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
                    : `The master lists have no certificate for ${p.issuingCountry || 'this country'}`
              }
              right={vouch ? <Status>Yes</Status> : listed ? <Status color={C.red}>No</Status> : <Status color={C.ink2}>Not checked</Status>}
            />
          </Sheet>
          <Heading>Enough to verify you?</Heading>
          <Sheet>
            <Row first minHeight={58} title="A genuine passport chip" sub="The strongest kind of evidence: signed by the country, checked on this phone" right={proof?.genuine ? <Status>Yes</Status> : <Status color={C.red}>No</Status>} />
            <Row minHeight={58} title="In date" sub={`Expires ${date(read.mrz.expiryDate)}`} right={proof?.current ? <Status>Yes</Status> : <Status color={C.red}>No</Status>} />
            <Row minHeight={58} title="A photo to match your face" sub={proof?.photo ? 'Read from the chip' : 'The chip gave no photo this reader can use'} right={proof?.photo ? <Status>Read</Status> : <Status color={C.red}>No</Status>} />
            <Row
              minHeight={58}
              title="Evidence for IAL2"
              sub={proof?.evidence ? 'What the federal identity standard asks a passport to show' : 'Not all three above, so this read would not count'}
              right={proof?.evidence ? <Status>Met</Status> : <Status color={C.red}>Not met</Status>}
            />
          </Sheet>
          <Note>
            {proof?.evidence
              ? 'One step is left before a person is verified at IAL2: matching a live face to the photo on the chip. This reader does not do that.'
              : 'IAL2 needs a genuine, in-date document and a photo to match a live face against.'}
          </Note>
          <Note>
            {result.real
              ? `Country certificates come from the ${MASTER_LIST.source}, last signed ${MASTER_LIST.issued}. Together they cover ${MASTER_LIST.countries} issuing states.`
              : 'The sample signer and country certificate are made up for this concept.'}
          </Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
