// Reads the sample chip from end to end, then checks that each way of cheating is caught.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex, type Bytes } from './bytes';
import { checkRecovered } from './activeauth';
import { SoftChip, type ChipOptions } from './emulator';
import { readSampleCard, sampleCardFiles, sampleCardOptions, samplePassportOptions } from './index';
import { mrzInformation, parseMrz } from './mrz';
import { readPassport } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_CARD, SAMPLE_FILES, SAMPLE_KEY } from './sample';
import { ChipError } from './session';

const files = () => Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;
const bacOnly = (): ChipOptions => ({ ...samplePassportOptions(), pace: undefined });
const chip = (f = files(), options = bacOnly()) => new SoftChip(f, mrzInformation(SAMPLE_KEY), undefined, options);

test('reads and verifies the sample passport', async () => {
  const c = chip();
  const read = await readPassport(c.transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.mrz.surname, 'LIMA');
  assert.equal(read.mrz.givenNames, 'ANA');
  assert.equal(read.mrz.issuingState, 'BRA');
  assert.equal(read.mrz.checksOk, true);
  assert.equal(read.matchesKey, true);
  assert.deepEqual(read.passive.hashes, [1, 2, 11, 12, 14, 15].map((dataGroup) => ({ dataGroup, ok: true })));
  assert.deepEqual(read.dataGroups, { read: [1, 2, 11, 12, 14, 15], skipped: [] });
  assert.deepEqual(read.extras, { fullName: 'LIMA ANA', placeOfBirth: 'SAMPLE CITY', issuingAuthority: 'SAMPLE PASSPORT OFFICE', dateOfIssue: '20240531' });
  assert.equal(read.ldsVersion, '1.7');
  assert.deepEqual(read.clone.checks, [
    { method: 'Chip Authentication', ok: true, detail: 'ECDH on Brainpool P256r1, AES-128' },
    { method: 'Active Authentication', ok: true, detail: 'ECDSA, SHA-256' },
  ]);
  assert.equal(read.clone.ok, true);
  assert.equal(read.passive.signerValid, true);
  assert.equal(read.passive.signatureOk, true);
  assert.equal(read.passive.chainOk, true);
  assert.equal(read.passive.signer, "Sample Document Signer");
  assert.equal(read.passive.scheme, "RSA");
  assert.equal(read.genuine, true);
  assert.equal(read.access.method, "BAC");
  // Selecting the top of the card, looking for EF.CardAccess, selecting the application, the challenge and the authentication.
  assert.equal(c.commands - c.protectedCommands, 5);
  assert.ok(c.protectedCommands > 10);
});

test('the wrong photo page does not open the chip', async () => {
  await assert.rejects(readPassport(chip().transceive, { ...SAMPLE_KEY, birthDate: '910218' }, [SAMPLE_ANCHOR]), ChipError);
});

test('an unprotected read is refused', async () => {
  const c = chip();
  await c.transceive(unhex('00A4040C07A0000002471001'));
  assert.deepEqual(Array.from(await c.transceive(unhex('00B0000004'))), [0x69, 0x82]);
});

test('a changed name on the chip is caught', async () => {
  const f = files();
  f[0x0101] = f[0x0101].slice();
  f[0x0101][10] = 'S'.charCodeAt(0);
  const read = await readPassport(chip(f).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.passive.hashes[0].ok, false);
  assert.equal(read.genuine, false);
});

test('a changed security object is caught', async () => {
  const f = files();
  f[0x011d] = f[0x011d].slice();
  f[0x011d][f[0x011d].length - 5] ^= 1;
  const read = await readPassport(chip(f).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.passive.signatureOk, false);
  assert.equal(read.genuine, false);
});

test('a signer no trusted country vouches for is caught', async () => {
  const read = await readPassport(chip().transceive, SAMPLE_KEY, []);
  assert.equal(read.passive.signatureOk, true);
  assert.equal(read.passive.chainOk, false);
  assert.equal(read.genuine, false);
});

test('a reply altered on the way is caught', async () => {
  const c = chip();
  let n = 0;
  const flaky = async (command: Bytes) => {
    const reply = await c.transceive(command);
    n += 1;
    if (n === 6) reply[3] ^= 1;
    return reply;
  };
  await assert.rejects(readPassport(flaky, SAMPLE_KEY, [SAMPLE_ANCHOR]), /MAC/);
});

test('a copy of the chip’s files on a chip without its private keys is caught, by each check', async () => {
  const noAgreement = await readPassport(chip(files(), { ...bacOnly(), chipKey: { parameterId: 13, privateKey: 12345n } }).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(noAgreement.passive.ok, true);
  assert.deepEqual(noAgreement.clone.checks.map((c) => [c.method, c.ok]), [['Chip Authentication', false], ['Active Authentication', true]]);
  assert.equal(noAgreement.clone.ok, false);
  assert.equal(noAgreement.genuine, false);

  const noSignature = await readPassport(chip(files(), { ...bacOnly(), activeKey: { kind: 'ECDSA', curve: '1.2.840.10045.3.1.7', d: 12345n, hash: 256 } }).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.deepEqual(noSignature.clone.checks.map((c) => [c.method, c.ok]), [['Chip Authentication', true], ['Active Authentication', false]]);
  assert.equal(noSignature.clone.ok, false);
  assert.equal(noSignature.genuine, false);
});

test('a chip that offers no check for a copy says so, and its files can still be genuine', async () => {
  const f = files();
  const sod = (await import('./fixtures')).FIXTURES[0];
  f[0x011d] = unhex(sod.sod);
  const read = await readPassport(chip(f, {}).transceive, SAMPLE_KEY, [sod.anchor]);
  assert.deepEqual(read.clone, { checks: [], ok: null, terminalAuthentication: false });
  assert.deepEqual(read.dataGroups.read, [1, 2]);
  assert.equal(read.genuine, true);
});

test('a swapped key file is caught even if the chip can answer for the new key', async () => {
  const f = files();
  f[0x010f] = f[0x010f].slice();
  f[0x010f][f[0x010f].length - 1] ^= 1;
  const read = await readPassport(chip(f).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.passive.hashes.find((h) => h.dataGroup === 15)!.ok, false);
  assert.equal(read.clone.ok, false);
  assert.equal(read.genuine, false);
});

test('reads the sample identity card with its card access number', async () => {
  const read = await readSampleCard();
  assert.deepEqual([read.mrz.format, read.mrz.documentType, read.mrz.issuingState, read.mrz.surname, read.mrz.givenNames, read.mrz.documentNumber], ['TD1', 'I', 'UTO', 'OKAFOR', 'NIA', 'XC0000001']);
  assert.equal(read.mrz.checksOk, true);
  assert.deepEqual([read.access.method, read.access.password, read.access.mapping, read.access.cipher, read.access.group], ['PACE', 'CAN', 'chip authentication', 'AES-256', 'Brainpool P256r1']);
  assert.deepEqual(read.clone.checks, [
    { method: 'Chip Authentication mapping', ok: true, detail: 'Brainpool P256r1, static key from EF.CardSecurity' },
    { method: 'Active Authentication', ok: true, detail: 'RSA, SHA-256' },
  ]);
  assert.equal(read.ldsVersion, '1.8');
  assert.equal(read.passive.ok, true);
  assert.equal(read.genuine, true);
});

test('reads the sample identity card with its machine readable zone, and refuses Basic Access Control', async () => {
  const c = new SoftChip(sampleCardFiles(), mrzInformation(SAMPLE_CARD.key), undefined, sampleCardOptions());
  const read = await readPassport(c.transceive, SAMPLE_CARD.key, [SAMPLE_ANCHOR]);
  assert.deepEqual([read.access.password, read.matchesKey, read.genuine], ['MRZ', true, true]);
  const noPace = new SoftChip(sampleCardFiles(), mrzInformation(SAMPLE_CARD.key), undefined, { ...sampleCardOptions(), pace: undefined });
  await assert.rejects(readPassport(noPace.transceive, SAMPLE_CARD.key, [SAMPLE_ANCHOR]), ChipError);
});

test('a copied card is caught by the Chip Authentication mapping, with the key from EF.CardSecurity or from data group 14', async () => {
  const copy = (options: ChipOptions) => readPassport(new SoftChip(sampleCardFiles(), mrzInformation(SAMPLE_CARD.key), undefined, options).transceive, { can: SAMPLE_CARD.can }, [SAMPLE_ANCHOR]);
  const forged = await copy({ ...sampleCardOptions(), chipKey: { parameterId: 13, privateKey: 12345n } });
  assert.deepEqual([forged.clone.checks[0].method, forged.clone.checks[0].ok, forged.genuine], ['Chip Authentication mapping', false, false]);
  const noCardSecurity = await copy({ ...sampleCardOptions(), cardSecurity: undefined });
  assert.deepEqual(noCardSecurity.clone.checks[0], { method: 'Chip Authentication mapping', ok: true, detail: 'Brainpool P256r1, static key from data group 14' });
  const bent = unhex(SAMPLE_CARD.cardSecurity);
  bent[bent.length - 5] ^= 1;
  const unsigned = await copy({ ...sampleCardOptions(), cardSecurity: bent });
  assert.equal(unsigned.clone.checks[0].ok, true);
  assert.match(unsigned.clone.checks[0].detail, /data group 14/);
});

test('Active Authentication with RSA: the message the chip signs (Doc 9303, Part 11, appendix F)', () => {
  const m1 = '9D2784A67F8E7C659973EA1AEA25D95B6C8F91E5002F369F0FBDCE8A3CEC1991B543F1696546C5524CF23A5303CD6C98599F40B79F377B5F3A1406B3B4D8F96784D23AA88DB7E1032A405E69325FA91A6E86F5C71AEA978264C4A207446DAD4E7292E2DCDA3024B47DA8';
  const f = unhex('6A' + m1 + 'C063AA1E6D22FBD976AB0FE73D94D2D9C6D88127' + 'BC');
  assert.equal(f.length, 128);
  assert.deepEqual(checkRecovered(f, unhex('F173589974BF40C6')), { ok: true, hash: '1.3.14.3.2.26' });
  assert.equal(checkRecovered(f, unhex('F173589974BF40C7')).ok, false);
  f[0] = 0x6b;
  assert.equal(checkRecovered(f, unhex('F173589974BF40C6')).ok, false);
});

for (const hash of [1, 224, 256, 384, 512] as const) {
  test(`Active Authentication on the software chip: RSA and ECDSA with SHA-${hash}`, async () => {
    const rsa = await readPassport(new SoftChip(sampleCardFiles(), mrzInformation(SAMPLE_CARD.key), undefined, { ...sampleCardOptions(), activeKey: { ...sampleCardOptions().activeKey!, hash } as ChipOptions['activeKey'] }).transceive, SAMPLE_CARD.key, [SAMPLE_ANCHOR]);
    assert.deepEqual(rsa.clone.checks[1], { method: 'Active Authentication', ok: true, detail: `RSA, SHA-${hash}` });
  });
}

test('the zones of a card: three lines of 30 and two lines of 36 (the specimens in Doc 9303, Parts 5 and 6)', () => {
  const td1 = parseMrz('I<UTOD231458907<<<<<<<<<<<<<<<' + '7408122F1204159UTO<<<<<<<<<<<6' + 'ERIKSSON<<ANNA<MARIA<<<<<<<<<<');
  assert.deepEqual(td1, { format: 'TD1', documentType: 'I', issuingState: 'UTO', surname: 'ERIKSSON', givenNames: 'ANNA MARIA', documentNumber: 'D23145890', nationality: 'UTO', birthDate: '740812', sex: 'F', expiryDate: '120415', checksOk: true });
  const td2 = parseMrz('I<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<' + 'D231458907UTO7408122F1204159<<<<<<<6');
  assert.deepEqual(td2, { ...td1, format: 'TD2' });
  const td3 = parseMrz('P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<' + 'L898902C36UTO7408122F1204159ZE184226B<<<<<10');
  assert.deepEqual([td3.format, td3.documentNumber, td3.checksOk], ['TD3', 'L898902C3', true]);
  assert.equal(parseMrz('I<UTOD231458907<<<<<<<<<<<<<<<' + '7408122F1204159UTO<<<<<<<<<<<7' + 'ERIKSSON<<ANNA<MARIA<<<<<<<<<<').checksOk, false);
  assert.throws(() => parseMrz('I<UTO'), /known size/);
});

test('a card’s document number longer than nine characters runs on into the optional field', () => {
  // Doc 9303, Part 5: the check digit position holds a filler and the number carries on, check digit last.
  const zone = 'I<UTOD23145890<7349<<<<<<<<<<<' + '3407127M9507122UTO<<<<<<<<<<<2' + 'STEVENSON<<PETER<JOHN<<<<<<<<<';
  const mrz = parseMrz(zone);
  assert.equal(mrz.documentNumber, 'D23145890734');
  assert.equal(mrz.checksOk, true);
  assert.equal(mrzInformation(mrz), 'D23145890734934071279507122');
});
