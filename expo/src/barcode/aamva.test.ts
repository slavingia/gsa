// The license barcode reader against payloads built for the sample people, in several versions of the standard and
// from several states and provinces. No real person's barcode is used.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fullName, isExpired, parseAamva, showDate } from './aamva';
import { encodeAamva, sampleBarcode } from './sample';

test('version 10, Ohio: Jordan Rivera', () => {
  const card = parseAamva(sampleBarcode('jordan').text);
  assert.equal(card.version, 10);
  assert.equal(card.jurisdictionVersion, 1);
  assert.equal(card.kind, 'DL');
  assert.deepEqual(card.issuer, { name: 'Ohio', code: 'OH', country: 'US' });
  assert.equal(fullName(card), 'JORDAN RIVERA');
  assert.equal(card.middle, '', 'NONE means no middle name');
  assert.deepEqual(card.born, { year: 1988, month: 4, day: 12 });
  assert.equal(showDate(card.expires), '06/30/2030');
  assert.equal(showDate(card.issued), '06/15/2022');
  assert.equal(card.number, 'SA000000');
  assert.equal(card.vehicleClass, 'D');
  assert.equal(card.street, '12 SAMPLE ST');
  assert.equal(card.city, 'COLUMBUS');
  assert.equal(card.postalCode, '43215', 'ZIP padded with zeros and spaces');
  assert.equal(card.sex, 'Male');
  assert.equal(card.eyes, 'Brown');
  assert.equal(card.height, '5 ft 9 in');
  assert.equal(card.realId, true);
  assert.equal(card.donor, true);
  assert.equal(card.veteran, true);
  assert.equal(card.discriminator, '0000000000SAMPLE');
  assert.equal(card.elements.ZOA, undefined, 'the jurisdiction subfile is not read as license fields');
  assert.equal(isExpired(card, new Date(2026, 11, 14)), false);
  assert.equal(isExpired(card, new Date(2030, 6, 1)), true);
});

test('version 8, Texas: Casey Morgan, still under the old name', () => {
  const card = parseAamva(sampleBarcode('casey').text);
  assert.equal(card.issuer?.name, 'Texas');
  assert.equal(card.family, 'WHITFIELD');
  assert.equal(card.first, 'CASEY');
  assert.equal(card.sex, 'Female');
  assert.equal(card.eyes, 'Green');
  assert.equal(card.height, '5 ft 6 in');
  assert.equal(showDate(card.born), '09/03/1996');
  assert.equal(card.vehicleClass, 'C');
  assert.equal(card.realId, true);
  assert.equal(card.donor, false);
});

test('someone with no license gets the stand-in sample', () => {
  assert.equal(sampleBarcode('ana').holder, 'Jordan Rivera');
});

test('version 1, Virginia: one full name, dates year first, feet and inches', () => {
  const text = encodeAamva({
    iin: '636000',
    version: 1,
    elements: [
      ['DAQ', 'T00000000'],
      ['DAA', 'RIVERA,JORDAN,ALEX'],
      ['DAG', '12 SAMPLE ST'],
      ['DAI', 'RICHMOND'],
      ['DAJ', 'VA'],
      ['DAK', '232190000'],
      ['DAR', 'D'],
      ['DBA', '20120412'],
      ['DBB', '19880412'],
      ['DBC', 'M'],
      ['DBD', '20040412'],
      ['DAU', '509'],
      ['DAY', 'BRO'],
    ],
  });
  const card = parseAamva(text);
  assert.equal(card.version, 1);
  assert.equal(card.jurisdictionVersion, null);
  assert.equal(card.issuer?.code, 'VA');
  assert.equal(card.family, 'RIVERA');
  assert.equal(card.first, 'JORDAN');
  assert.equal(card.middle, 'ALEX');
  assert.deepEqual(card.born, { year: 1988, month: 4, day: 12 });
  assert.equal(card.height, '5 ft 9 in');
  assert.equal(card.vehicleClass, 'D');
  assert.equal(card.sex, 'Male');
  assert.equal(card.realId, null, 'version 1 says nothing about REAL ID');
  assert.equal(isExpired(card, new Date(2026, 11, 14)), true);
});

test('version 3, New York ID card: given names together in DCT, not REAL ID', () => {
  const text = encodeAamva({
    iin: '636001',
    version: 3,
    jurisdictionVersion: 0,
    kind: 'ID',
    elements: [
      ['DCT', 'CASEY,LEE'],
      ['DCS', 'MORGAN'],
      ['DBB', '09031996'],
      ['DBA', '09032031'],
      ['DAQ', '000000000'],
      ['DBC', '9'],
      ['DAU', '170 cm'],
      ['DDA', 'N'],
    ],
  });
  const card = parseAamva(text);
  assert.equal(card.kind, 'ID');
  assert.equal(card.issuer?.name, 'New York');
  assert.equal(fullName(card), 'CASEY LEE MORGAN');
  assert.equal(card.sex, 'Not specified');
  assert.equal(card.height, '170 cm');
  assert.equal(card.realId, false);
  assert.equal(card.vehicleClass, '');
});

test('version 9, Ontario: dates year first in Canada, postal code spaced', () => {
  const text = encodeAamva({
    iin: '636012',
    version: 9,
    jurisdictionVersion: 0,
    elements: [
      ['DCA', 'G'],
      ['DCS', 'LIMA'],
      ['DAC', 'ANA'],
      ['DAD', ''],
      ['DBB', '19910217'],
      ['DBA', '20290217'],
      ['DBD', '20240217'],
      ['DAG', '18 SAMPLE ST'],
      ['DAI', 'TORONTO'],
      ['DAJ', 'ON'],
      ['DAK', 'M5V0A0'],
      ['DAQ', 'L0000-00000-00000'],
      ['DCG', 'CAN'],
      ['DBC', '2'],
    ],
  });
  const card = parseAamva(text);
  assert.equal(card.issuer?.country, 'CA');
  assert.equal(card.issuer?.name, 'Ontario');
  assert.deepEqual(card.born, { year: 1991, month: 2, day: 17 });
  assert.deepEqual(card.expires, { year: 2029, month: 2, day: 17 });
  assert.equal(card.postalCode, 'M5V 0A0');
  assert.equal(card.realId, null, 'Canadian cards have no REAL ID field');
});

test('separators mangled by a scanner: CR for LF, no record separator, offsets off', () => {
  const clean = sampleBarcode('jordan').text;
  const crOnly = clean.replace(/\n/g, '\r');
  const noRs = clean.replace(/\u001e/g, '');
  const crlf = clean.replace(/\n/g, '\r\n');
  for (const text of [crOnly, noRs, crlf, `﻿${clean}`]) {
    const card = parseAamva(text);
    assert.equal(fullName(card), 'JORDAN RIVERA');
    assert.equal(showDate(card.born), '04/12/1988');
    assert.equal(card.realId, true);
    assert.equal(card.issuer?.code, 'OH');
  }
});

test('an unknown IIN falls back to the state on the card', () => {
  const text = encodeAamva({ iin: '999999', version: 10, jurisdictionVersion: 0, elements: [['DCS', 'RIVERA'], ['DAC', 'JORDAN'], ['DAJ', 'OH'], ['DBB', '04121988']] });
  assert.equal(parseAamva(text).issuer?.name, 'Ohio');
});

test('not a license barcode', () => {
  assert.throws(() => parseAamva('https://example.com'));
  assert.throws(() => parseAamva('@\n\u001e\rhello'));
});
