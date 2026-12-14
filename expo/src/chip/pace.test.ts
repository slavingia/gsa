// The worked example of PACE with the generic mapping over ECDH in ICAO Doc 9303, Part 11, Appendix G.1
// (Brainpool P256r1, AES-128). The reader is fed the example's ephemeral keys, and must send the example's
// commands byte for byte and arrive at the example's session keys.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ascii, hex, unhex, type Bytes } from './bytes';
import { sha1 } from './crypto';
import { mrzInformation } from './mrz';
import { authToken, choosePace, decryptNonce, mapGenerator, pace, paceCurve, parseCardAccess, passwordKey, publicKey, sharedSecret } from './pace';

const INFO = mrzInformation({ documentNumber: 'T22000129', birthDate: '640812', expiryDate: '101031' });
const PACE_INFO = '3012060A04007F0007020204020202010202010D';
const PROTOCOL = '0.4.0.127.0.7.2.2.4.2.2';

const X = {
  z: '95A3A016522EE98D01E76CB6B98B42C3',
  s: '3F00C4D39D153F2B2A214A078D899B22',
  terminalMapKey: '7F4EF07B9EA82FD78AD689B38D0BC78CF21F249D953BC46F4C6E19259C010F99',
  terminalMapPublic: '04' + '7ACF3EFC982EC45565A4B155129EFBC74650DCBFA6362D896FC70262E0C2CC5E' + '544552DCB6725218799115B55C9BAA6D9F6BC3A9618E70C25AF71777A9C4922D',
  chipMapKey: '498FF49756F2DC1587840041839A85982BE7761D14715FB091EFA7BCE9058560',
  chipMapPublic: '04' + '824FBA91C9CBE26BEF53A0EBE7342A3BF178CEA9F45DE0B70AA601651FBA3F57' + '30D8C879AAA9C9F73991E61B58F4D52EB87A0A0C709A49DC63719363CCD13C54',
  h: '04' + '60332EF2450B5D247EF6D3868397D398852ED6E8CAF6FFEEF6BF85CA57057FD5' + '0840CA7415BAF3E43BD414D35AA4608B93A2CAF3A4E3EA4E82C9C13D03EB7181',
  mapped: '04' + '8CED63C91426D4F0EB1435E7CB1D74A46723A0AF21C89634F65A9AE87A9265E2' + '8C879506743F8611AC33645C5B985C80B5F09A0B83407C1B6A4D857AE76FE522',
  terminalKey: 'A73FB703AC1436A18E0CFA5ABB3F7BEC7A070E7A6788486BEE230C4A22762595',
  terminalPublic: '04' + '2DB7A64C0355044EC9DF190514C625CBA2CEA48754887122F3A5EF0D5EDD301C' + '3556F3B3B186DF10B857B58F6A7EB80F20BA5DC7BE1D43D9BF850149FBB36462',
  chipKey: '107CF58696EF6155053340FD633392BA81909DF7B9706F226F32086C7AFF974A',
  chipPublic: '04' + '9E880F842905B8B3181F7AF7CAA9F0EFB743847F44A306D2D28C1D9EC65DF6DB' + '7764B22277A2EDDC3C265A9F018F9CB852E111B768B326904B59A0193776F094',
  secret: '28768D20701247DAE81804C9E780EDE582A9996DB4A315020B2733197DB84925',
  ksEnc: 'F5F0E35C0D7161EE6724EE513A0D9A7F',
  ksMac: 'FE251C7858B356B24514B3BD5F4297D1',
  tIfd: 'C2B0BD78D94BA866',
  tIc: '3ABB9674BCE93C08',
};

test('the password key from the machine readable zone', () => {
  assert.equal(INFO, 'T22000129364081251010318');
  assert.equal(hex(sha1(ascii(INFO))), '7E2D2A41C74EA0B38CD36F863939BFA8E9032AAD');
  assert.equal(hex(passwordKey(INFO, 16)), '89DED1B26624EC1E634C1989302849DD');
});

test('EF.CardAccess and the choice of protocol', () => {
  const infos = parseCardAccess(unhex('3114' + PACE_INFO));
  assert.deepEqual(infos, [{ protocol: PROTOCOL, version: 2, parameterId: 13 }]);
  assert.deepEqual(choosePace(infos), infos[0]);
  assert.equal(choosePace([{ protocol: '0.4.0.127.0.7.2.2.4.1.2', version: 2, parameterId: 0 }]), null);
});

test('each step of the ECDH generic mapping', () => {
  const curve = paceCurve(13);
  const s = decryptNonce(passwordKey(INFO, 16), unhex(X.z));
  assert.equal(hex(s), X.s);
  assert.equal(hex(publicKey(curve.G, BigInt('0x' + X.terminalMapKey))), X.terminalMapPublic);
  assert.equal(hex(publicKey(curve.G, BigInt('0x' + X.chipMapKey))), X.chipMapPublic);
  const { h, mapped } = mapGenerator(curve, s, BigInt('0x' + X.terminalMapKey), unhex(X.chipMapPublic));
  assert.equal(hex(h.toBytes(false)), X.h);
  assert.equal(hex(mapped.toBytes(false)), X.mapped);
  assert.equal(hex(mapGenerator(curve, s, BigInt('0x' + X.chipMapKey), unhex(X.terminalMapPublic)).mapped.toBytes(false)), X.mapped);
  assert.equal(hex(publicKey(mapped, BigInt('0x' + X.terminalKey))), X.terminalPublic);
  assert.equal(hex(publicKey(mapped, BigInt('0x' + X.chipKey))), X.chipPublic);
  assert.equal(hex(sharedSecret(curve, BigInt('0x' + X.terminalKey), unhex(X.chipPublic))), X.secret);
  assert.equal(hex(sharedSecret(curve, BigInt('0x' + X.chipKey), unhex(X.terminalPublic))), X.secret);
  assert.equal(hex(authToken(unhex(X.ksMac), PROTOCOL, unhex(X.chipPublic))), X.tIfd);
  assert.equal(hex(authToken(unhex(X.ksMac), PROTOCOL, unhex(X.terminalPublic))), X.tIc);
});

test('the whole exchange, command by command', async () => {
  const script: [string, string][] = [
    ['0022C1A40F800A04007F00070202040202830101', '9000'],
    ['10860000027C0000', '7C128010' + X.z + '9000'],
    ['10860000457C438141' + X.terminalMapPublic + '00', '7C438241' + X.chipMapPublic + '9000'],
    ['10860000457C438341' + X.terminalPublic + '00', '7C438441' + X.chipPublic + '9000'],
    ['008600000C7C0A8508' + X.tIfd + '00', '7C0A8608' + X.tIc + '9000'],
  ];
  let step = 0;
  const send = async (command: Bytes) => {
    assert.equal(hex(command), script[step][0], `command ${step + 1}`);
    return unhex(script[step++][1]);
  };
  const keys = [X.terminalMapKey, X.terminalKey];
  const random = (n: number) => {
    const k = unhex(keys.shift()!);
    assert.equal(k.length, n);
    return k;
  };
  const session = await pace(send, parseCardAccess(unhex('3114' + PACE_INFO))[0], INFO, random);
  assert.equal(step, script.length);
  assert.equal(hex(session.ksEnc), X.ksEnc);
  assert.equal(hex(session.ksMac), X.ksMac);
  assert.equal(hex(session.ssc), '00'.repeat(16));
  assert.equal(session.aes, true);
});

test('a wrong token from the chip is refused', async () => {
  const replies = ['9000', '7C128010' + X.z + '9000', '7C438241' + X.chipMapPublic + '9000', '7C438441' + X.chipPublic + '9000', '7C0A86080000000000000000' + '9000'];
  const keys = [X.terminalMapKey, X.terminalKey];
  await assert.rejects(
    pace(async () => unhex(replies.shift()!), parseCardAccess(unhex('3114' + PACE_INFO))[0], INFO, () => unhex(keys.shift()!)),
    /token/,
  );
});
