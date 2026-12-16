import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildMrz, checkDigit } from './mrz';
import { scanLine, scanMrz, steady } from './mrz-scan';

const ICAO_1 = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<';
const ICAO_2 = 'L898902C36UTO7408122F1204159ZE184226B<<<<<10';

test('the specimen in ICAO Doc 9303 part 4 reads, with every check digit', () => {
  const found = scanMrz([ICAO_1, ICAO_2]);
  assert.deepEqual(found && { documentNumber: found.documentNumber, birthDate: found.birthDate, expiryDate: found.expiryDate }, { documentNumber: 'L898902C3', birthDate: '740812', expiryDate: '120415' });
  assert.equal(found?.line, ICAO_2);
  assert.equal(checkDigit('L898902C3'), '6');
});

test('what a camera does to it is undone by field type and check digit, not by guessing', () => {
  const spaced = 'L898902C36UTO74O8I22F12O4I59ZE184226B<<<<<1O';
  assert.equal(scanLine(spaced)?.line, ICAO_2);
  assert.equal(scanLine('l898902c36 uto7408122f1204159ze184226b«««««10')?.line, ICAO_2);
  assert.equal(scanLine('L898902C36UT07408122F1204159ZE184226B<<<<<10')?.line, ICAO_2);
  assert.equal(scanLine('L8989O2C36UTO7408122F1204159ZE184226B<<<<<10'), null);
  assert.equal(scanLine('L898902C36UTO7408122F1204159ZE184226B<<<<<1')?.line, undefined);
  assert.equal(scanLine('L898902C36UTO7408122F1204159ZE184226B<<<<<<10'), null);
});

test('a wrong character is refused, except the rare letter whose value differs by ten, which the check digits cannot see', () => {
  let wrong = 0;
  for (let at = 0; at < 44; at++) {
    if (ICAO_2[at] === '<' || (at >= 10 && at <= 12) || at === 20) continue;
    for (const put of ['4', '7', '9']) {
      if (ICAO_2[at] === put) continue;
      const chars = [...ICAO_2];
      chars[at] = put;
      const read = scanLine(chars.join(''));
      if ((at >= 13 && at <= 19) || (at >= 21 && at <= 27)) assert.equal(read, null, `position ${at}`);
      if (read) wrong++;
      assert.notEqual(read?.line, ICAO_2);
    }
  }
  assert.ok(wrong <= 1, `${wrong} single wrong characters passed both of their check digits`);
  assert.equal(scanMrz(['nothing', 'here']), null);
  assert.equal(scanMrz([]), null);
});

test('a U.S. passport number is a letter or digit then eight digits, so letters read there are digits', () => {
  const line = (number: string, nationality = 'USA') => buildMrz({ issuingState: nationality, surname: 'SAMPLE', givenNames: 'ALEX', documentNumber: number, nationality, birthDate: '910217', sex: 'F', expiryDate: '340531' }).slice(44);
  const plain = line('A01805123');
  assert.equal(scanLine(plain)?.documentNumber, 'A01805123');
  assert.equal(scanLine(plain.replace('A01805123', 'AOI8O5I23'))?.documentNumber, 'A01805123');
  assert.equal(scanLine(plain.replace('A01805123', 'A0180S123'))?.documentNumber, 'A01805123');
  assert.equal(scanLine(plain.replace('USA', 'U5A'))?.documentNumber, 'A01805123');
  assert.equal(scanLine(line('530118052'))?.documentNumber, '530118052');
  assert.equal(scanLine(plain.replace('A01805123', 'A01805X23')), null);
  const other = line('XS0000000', 'UTO');
  assert.equal(scanLine(other)?.documentNumber, 'XS0000000');
  assert.equal(scanLine(other.replace('XS0000000', 'XSO000000')), null);
  assert.equal(scanLine(other)?.line.slice(28, 42), '<<<<<<<<<<<<<<');
});

test('lines arrive split, joined or beside other text', () => {
  assert.equal(scanMrz(['PASSPORT', 'United States of America', ICAO_1, ICAO_2])?.documentNumber, 'L898902C3');
  assert.equal(scanMrz([ICAO_1 + ICAO_2])?.documentNumber, 'L898902C3');
  assert.equal(scanMrz([ICAO_1, ICAO_2.slice(0, 20), ICAO_2.slice(20)])?.documentNumber, 'L898902C3');
  const other = 'XS0000000' + checkDigit('XS0000000');
  assert.equal(scanMrz([ICAO_2, other])?.documentNumber, 'L898902C3');
});

test('a reading counts only when the same one is seen on consecutive frames', () => {
  const accept = steady(3);
  const one = scanLine(ICAO_2);
  assert.equal(accept(one), null);
  assert.equal(accept(one), null);
  assert.equal(accept(null), null);
  assert.equal(accept(one), null);
  assert.equal(accept(one), null);
  assert.equal(accept(one)?.documentNumber, 'L898902C3');
});

test('what Apple’s text recognition returned for drawn photo pages reads to the right three fields', async () => {
  const { default: seen } = await import('./mrz-vision.fixture.json', { with: { type: 'json' } });
  assert.equal(seen.length, 18);
  for (const { case: name, lines } of seen as { case: string; lines: string[] }[]) {
    const found = scanMrz(lines);
    const expected = name.startsWith('specimen') ? { documentNumber: 'L898902C3', birthDate: '740812', expiryDate: '120415' } : { documentNumber: 'A01805123', birthDate: '910217', expiryDate: '340531' };
    assert.deepEqual(found && { documentNumber: found.documentNumber, birthDate: found.birthDate, expiryDate: found.expiryDate }, expected, name);
  }
});
