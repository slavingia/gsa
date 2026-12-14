// The worked example in ICAO Doc 9303, Part 11, Appendix D. If these pass, the reader derives the same keys and
// produces the same bytes as the standard says a reader must.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hex, unhex } from './bytes';
import { accessKeys, checkDigit, mrzInformation } from './mrz';
import { buildAuthentication, finishAuthentication, protect, unprotect } from './session';

const INFO = 'L898902C<369080619406236';

test('check digits', () => {
  assert.equal(checkDigit('L898902C<'), '3');
  assert.equal(checkDigit('690806'), '1');
  assert.equal(checkDigit('940623'), '6');
  assert.equal(mrzInformation({ documentNumber: 'L898902C', birthDate: '690806', expiryDate: '940623' }), INFO);
});

test('access keys from the machine readable zone', () => {
  const { seed, kEnc, kMac } = accessKeys(INFO);
  assert.equal(hex(seed), '239AB9CB282DAF66231DC5A4DF6BFBAE');
  assert.equal(hex(kEnc), 'AB94FDECF2674FDFB9B391F85D7F76F2');
  assert.equal(hex(kMac), '7962D9ECE03D1ACD4C76089DCE131543');
});

test('authentication and session keys', () => {
  const { kEnc, kMac } = accessKeys(INFO);
  const rndIc = unhex('4608F91988702212');
  const rndIfd = unhex('781723860C06C226');
  const kIfd = unhex('0B795240CB7049B01C19B33E32804F0B');
  assert.equal(hex(buildAuthentication(kEnc, kMac, rndIc, rndIfd, kIfd)), '72C29C2371CC9BDB65B779B8E8D37B29ECC154AA56A8799FAE2F498F76ED92F25F1448EEA8AD90A7');
  const session = finishAuthentication(kEnc, kMac, rndIc, rndIfd, kIfd, unhex('46B9342A41396CD7386BF5803104D7CEDC122B9132139BAF2EEDC94EE178534F2F2D235D074D7449'));
  assert.equal(hex(session.ksEnc), '979EC13B1CBFE9DCD01AB0FED307EAE5');
  assert.equal(hex(session.ksMac), 'F1CB1F1FB5ADF208806B89DC579DC1F8');
  assert.equal(hex(session.ssc), '887022120C06C226');
});

test('secure messaging', () => {
  const session = { ksEnc: unhex('979EC13B1CBFE9DCD01AB0FED307EAE5'), ksMac: unhex('F1CB1F1FB5ADF208806B89DC579DC1F8'), ssc: unhex('887022120C06C226') };
  assert.equal(hex(protect(session, unhex('00A4020C'), unhex('011E'))), '0CA4020C158709016375432908C044F68E08BF8B92D635FF24F800');
  assert.equal(unprotect(session, unhex('990290008E08FA855A5D4C50A8ED9000')).status, 0x9000);
  assert.equal(hex(protect(session, unhex('00B00000'), undefined, 4)), '0CB000000D9701048E08ED6705417E96BA5500');
  const first = unprotect(session, unhex('8709019FF0EC34F9922651990290008E08AD55CC17140B2DED9000'));
  assert.equal(hex(first.data), '60145F01');
  assert.equal(hex(protect(session, unhex('00B00004'), undefined, 0x12)), '0CB000040D9701128E082EA28A70F3C7B53500');
  const rest = unprotect(session, unhex('871901FB9235F4E4037F2327DCC8964F1F9B8C30F42C8E2FFF224A990290008E08C8B2787EAEA07D749000'));
  assert.equal(hex(rest.data), '04303130365F36063034303030305C026175');
});
