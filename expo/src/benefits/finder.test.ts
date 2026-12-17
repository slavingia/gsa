import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BENEFITS, benefit, benefitsFor, CRITERIA, dateMeets, EVENT_IDS, EVENTS, known, PERIODS, questions, sorted, standing, type Answers } from './finder';

const NOW = new Date(2026, 11, 17);

test('the data is the three life events USA.gov published, with every rule answerable', () => {
  assert.deepEqual(EVENT_IDS, ['death-of-a-loved-one', 'disability', 'retirement']);
  assert.equal(BENEFITS.length, 66);
  for (const b of BENEFITS) {
    assert.match(b.link, /^https:\/\/[a-z0-9.-]+\.(gov|mil)(\/|$)/, `${b.id} links to a government page`);
    assert.ok(b.title && b.agency && b.summary);
    for (const rule of b.rules) {
      const c = CRITERIA[rule.key];
      assert.ok(c, `${b.id}: ${rule.key}`);
      assert.ok(rule.accept.length > 0);
      if (c.type === 'boolean') assert.deepEqual(rule.accept, [true]);
      if (c.values) for (const v of rule.accept) assert.ok(c.values.includes(v as string), `${b.id}: ${v}`);
      if (c.type === 'date') for (const v of rule.accept) assert.match(v as string, /^[<>](\d+years|\d\d-\d\d-\d{4})$/);
    }
  }
});

test('an age rule reads as the site reads it', () => {
  assert.equal(dateMeets('12/16/1961', ['>65years'], NOW), true);
  assert.equal(dateMeets('12/18/1961', ['>65years'], NOW), false);
  assert.equal(dateMeets('01/01/2010', ['<18years'], NOW), true);
  assert.equal(dateMeets('01/01/1990', ['>18years', '<64years'], NOW), true);
  assert.equal(dateMeets('01/01/1950', ['>18years', '<64years'], NOW), false);
  assert.equal(dateMeets('06/15/1977', ['<01-01-1978'], NOW), true);
  assert.equal(dateMeets('06/15/2020', ['>01-20-2020'], NOW), true);
});

test('an unanswered question never rules a benefit out, and a wrong answer does', () => {
  const vdc = benefit('va-disability-compensation')!;
  assert.deepEqual(standing(vdc, {}, NOW), { standing: 'maybe', met: 0, of: 3 });
  assert.equal(standing(vdc, { applicant_served_in_active_military: 'yes' }, NOW).standing, 'maybe');
  assert.equal(standing(vdc, { applicant_served_in_active_military: 'no' }, NOW).standing, 'no');
  assert.equal(standing(vdc, { applicant_served_in_active_military: 'yes', applicant_disability: true, applicant_service_disability: true }, NOW).standing, 'yes');
});

test('what the wallet holds answers only what a card or record states', () => {
  const jordan = known({ born: '04/12/1990', marriage: {} as never }, ['passport', 'license', 'veteran']);
  assert.deepEqual(jordan.map((k) => [k.key, k.answer]), [
    ['applicant_date_of_birth', '04/12/1990'],
    ['applicant_served_in_active_military', 'yes'],
    ['applicant_citizen_status', true],
    ['applicant_marital_status', 'married'],
  ]);
  const casey = known({ born: '09/03/1996' }, ['passport', 'cac']);
  assert.deepEqual(casey.find((k) => k.key === 'applicant_service_status')?.answer, 'an active-duty service member');
  // No passport is not an answer about citizenship, and no veteran ID is not "did not serve".
  assert.deepEqual(known({ born: '02/17/1991' }, ['itin']).map((k) => k.key), ['applicant_date_of_birth']);
});

test('a veteran with a service-connected disability is sorted first, and a civilian is ruled out of VA benefits', () => {
  const veteran: Answers = { applicant_date_of_birth: '04/12/1990', applicant_served_in_active_military: 'yes', applicant_disability: true, applicant_service_disability: true };
  const lists = sorted('disability', veteran, NOW);
  assert.ok(lists.yes.some((r) => r.benefit.id === 'va-disability-compensation'));
  assert.equal(lists.yes.length + lists.maybe.length + lists.no.length, benefitsFor('disability').length);
  const civilian = sorted('disability', { applicant_served_in_active_military: 'no' }, NOW);
  assert.ok(civilian.no.some((r) => r.benefit.id === 'va-disability-compensation'));
  assert.ok(!civilian.yes.length);
});

test('every question a life event asks can be answered without typing', () => {
  for (const event of EVENT_IDS) {
    assert.ok(EVENTS[event].title && EVENTS[event].summary);
    for (const group of questions(event)) for (const key of group.keys) {
      const c = CRITERIA[key];
      assert.ok(c.type === 'boolean' || c.values?.length || PERIODS[key], `${event}: ${key}`);
    }
  }
  for (const [key, periods] of Object.entries(PERIODS)) {
    assert.equal(CRITERIA[key].type, 'date');
    for (const b of BENEFITS) for (const rule of b.rules) if (rule.key === key) {
      assert.ok(periods.some((p) => dateMeets(p.date(NOW), rule.accept as string[], NOW)), `${b.id} can be met`);
      assert.ok(periods.some((p) => !dateMeets(p.date(NOW), rule.accept as string[], NOW)), `${b.id} can be missed`);
    }
  }
});
