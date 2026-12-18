import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer, clear, finder, remember } from './answers';
import { benefitIn, dateMeets, dayOf, EVENT_IDS, eventIn, fromPassport, heard, host, judge, LANGUAGES, meets, opens, realDay, shown, sorted, SOURCE, YES, type Answers, type Day, type Rule } from './finder';
import { dated, fills, found, foundWords } from '../words';

const TODAY: Day = { year: 2026, month: 12, day: 17 };
const shift = (day: Day, years: number, days = 0): Day => dayOf(new Date(day.year - years, day.month - 1, day.day + days));

test('the copy is the three life events USA.gov publishes, in English and Spanish, and every rule can be read', () => {
  assert.match(SOURCE.retrieved, /^\d{4}-\d\d-\d\d$/);
  assert.equal(SOURCE.files.length, 6);
  for (const file of SOURCE.files) assert.match(file.url, /^https:\/\/www\.usa\.gov\/s3\/files\/benefit-finder\/api\/life-event\/(es_)?(death|disability|retirement)\.json$/);
  for (const language of LANGUAGES) {
    for (const id of EVENT_IDS) {
      const event = eventIn(language, id);
      assert.ok(event.name && event.about && event.sections.length > 0 && event.benefits.length > 10, `${language} ${id}`);
      const asked = new Map(event.sections.flatMap((section) => section.questions).map((question) => [question.key, question]));
      for (const question of asked.values()) {
        assert.ok(question.legend, question.key);
        if (question.type === 'choice') assert.ok((question.options?.length ?? 0) >= 2, question.key);
        if (question.when) assert.ok(asked.get(question.when.key)?.options?.[question.when.is], `${question.key} depends on an answer that exists`);
      }
      for (const benefit of event.benefits) {
        assert.ok(benefit.title && benefit.agency && benefit.summary, benefit.id);
        assert.ok(opens(benefit.link), `${benefit.id} links to a government page: ${benefit.link}`);
        assert.doesNotMatch(benefit.title + benefit.summary + benefit.agency, /<[a-z/]|&[a-z]+;/i, `${benefit.id} carries no markup`);
        assert.ok(benefit.rules.length > 0, benefit.id);
        for (const rule of benefit.rules) {
          const question = asked.get(rule.key);
          if (rule.unasked) assert.equal(question, undefined, `${benefit.id}: ${rule.key}`);
          else if (rule.dates) {
            assert.equal(question?.type, 'date');
            for (const accepted of rule.dates) assert.match(accepted, /^(<=|>=|<|>|=)(\d+years|\d\d-\d\d-\d{4})$/);
          } else {
            assert.equal(question?.type, 'choice', `${benefit.id}: ${rule.key}`);
            for (const index of rule.accept ?? []) assert.ok(question?.options?.[index], `${benefit.id}: ${rule.key} accepts an answer the form offers`);
          }
        }
      }
    }
  }
});

test('English and Spanish ask the same questions with the same answers in the same places', () => {
  for (const id of EVENT_IDS) {
    const shape = (language: 'en' | 'es') => eventIn(language, id).sections.map((section) => section.questions.map((question) => [question.key, question.type, question.options?.length ?? 0, question.when ?? null]));
    assert.deepEqual(shape('en'), shape('es'));
  }
  const citizen = (language: 'en' | 'es') => eventIn(language, 'retirement').sections.flatMap((section) => section.questions).find((question) => question.key === 'applicant_citizen_status')?.options?.[YES];
  assert.equal(citizen('en'), 'Yes');
  assert.equal(citizen('es'), 'Sí');
});

test('a date compared with a day reads as USA.gov’s own tests read it', () => {
  const same = { year: 2023, month: 1, day: 1 };
  const closer = { year: 2023, month: 1, day: 2 };
  const further = { year: 2022, month: 12, day: 30 };
  const table: [string, boolean, boolean, boolean][] = [
    ['>01-01-2023', false, true, false],
    ['>=01-01-2023', true, true, false],
    ['<01-01-2023', false, false, true],
    ['<=01-01-2023', true, false, true],
    ['=01-01-2023', true, false, false],
  ];
  for (const [rule, isSame, isCloser, isFurther] of table) {
    assert.equal(dateMeets(same, rule, TODAY), isSame, `${rule} same`);
    assert.equal(dateMeets(closer, rule, TODAY), isCloser, `${rule} closer`);
    assert.equal(dateMeets(further, rule, TODAY), isFurther, `${rule} further`);
  }
});

test('a date compared with a length of time reads as USA.gov’s own tests read it', () => {
  const same = shift(TODAY, 18);
  const older = shift(TODAY, 18, -1);
  const younger = shift(TODAY, 18, 1);
  const table: [string, boolean, boolean, boolean][] = [
    ['>18years', false, true, false],
    ['>=18years', true, true, false],
    ['<18years', false, false, true],
    ['<=18years', true, false, true],
    ['=18years', true, false, false],
  ];
  for (const [rule, isSame, isOlder, isYounger] of table) {
    assert.equal(dateMeets(same, rule, TODAY), isSame, `${rule} same`);
    assert.equal(dateMeets(older, rule, TODAY), isOlder, `${rule} older`);
    assert.equal(dateMeets(younger, rule, TODAY), isYounger, `${rule} younger`);
  }
  assert.equal(dateMeets({ year: 1977, month: 1, day: 1 }, '<01-01-1978', TODAY), true);
  assert.equal(dateMeets({ year: 1977, month: 1, day: 1 }, '>01-01-1978', TODAY), false);
  assert.equal(dateMeets(shift(TODAY, 0, -1), '<2years', TODAY), true);
  assert.equal(dateMeets(shift(TODAY, 3), '<2years', TODAY), false);
  assert.equal(dateMeets({ year: 1978, month: 1, day: 1 }, '>18years', TODAY), true);
  assert.equal(dateMeets({ year: 1978, month: 1, day: 1 }, '<64years', TODAY), true);
  assert.equal(dateMeets(shift(TODAY, 61), '>=62years', TODAY), false);
  assert.equal(dateMeets(shift(TODAY, 62), '>=62years', TODAY), true);
  assert.equal(dateMeets(shift(TODAY, 63), '>=62years', TODAY), true);
  assert.equal(dateMeets(same, 'about 18', TODAY), false);
});

test('an unanswered question is not a no: it leaves a benefit open, and only an answer rules it out', () => {
  const event = eventIn('en', 'disability');
  const benefit = event.benefits.find((entry) => entry.rules.length >= 2 && entry.rules.every((rule) => rule.accept))!;
  const right: Answers = Object.fromEntries(benefit.rules.map((rule) => [rule.key, rule.accept![0]]));
  assert.deepEqual(judge(benefit, {}, TODAY), { benefit, standing: 'more', met: 0, of: benefit.rules.length });
  const [first, ...rest] = benefit.rules;
  assert.equal(judge(benefit, { [first.key]: first.accept![0] }, TODAY).standing, 'more');
  assert.equal(judge(benefit, right, TODAY).standing, 'likely');
  const question = event.sections.flatMap((section) => section.questions).find((entry) => entry.key === rest[0].key)!;
  const refused = question.options!.findIndex((_, index) => !rest[0].accept!.includes(index));
  assert.ok(refused >= 0);
  assert.equal(judge(benefit, { ...right, [rest[0].key]: refused }, TODAY).standing, 'not');
  const none = sorted(event, {}, TODAY);
  assert.equal(none.likely.length, 0);
  assert.equal(none.not.length, 0);
  assert.equal(none.more.length, event.benefits.length);
});

test('one rule is met, not met or open', () => {
  const choice: Rule = { key: 'a', label: 'A', accept: [0, 2] };
  assert.equal(meets(choice, {}, TODAY), null);
  assert.equal(meets(choice, { a: 2 }, TODAY), true);
  assert.equal(meets(choice, { a: 1 }, TODAY), false);
  const age: Rule = { key: 'born', label: 'B', dates: ['>=62years'] };
  assert.equal(meets(age, {}, TODAY), null);
  assert.equal(meets(age, { born: { year: 1950, month: 5, day: 1 } }, TODAY), true);
  assert.equal(meets(age, { born: { year: 1990, month: 5, day: 1 } }, TODAY), false);
  assert.equal(meets({ key: 'a', label: 'never asked', unasked: true }, { a: 0 }, TODAY), null);
});

test('a rule on something the form never asks keeps a benefit open and never promises it', () => {
  let seen = 0;
  for (const language of LANGUAGES) {
    for (const id of EVENT_IDS) {
      const event = eventIn(language, id);
      const everything: Answers = {};
      for (const question of event.sections.flatMap((section) => section.questions)) everything[question.key] = question.type === 'date' ? { year: 1950, month: 1, day: 1 } : 0;
      for (const benefit of event.benefits.filter((entry) => entry.rules.some((rule) => rule.unasked))) {
        seen += 1;
        assert.notEqual(judge(benefit, everything, TODAY).standing, 'likely', `${language} ${benefit.id}`);
      }
    }
  }
  assert.ok(seen > 0);
  assert.ok(SOURCE.notes.length >= seen);
});

test('a follow-up question is asked only after its answer, and its answer is dropped when it is hidden', () => {
  const event = eventIn('en', 'disability');
  const questions = event.sections.flatMap((section) => section.questions);
  const child = questions.find((question) => question.when)!;
  const parent = child.when!;
  assert.equal(shown(child, {}), false);
  assert.equal(shown(child, { [parent.key]: parent.is }), true);
  assert.equal(shown(child, { [parent.key]: parent.is + 1 }), false);
  assert.deepEqual(heard(event, { [parent.key]: parent.is + 1, [child.key]: 0 }), { [parent.key]: parent.is + 1 });
  assert.deepEqual(heard(event, { [parent.key]: parent.is, [child.key]: 0, stray: 1 }), { [parent.key]: parent.is, [child.key]: 0 });
});

test('a typed date must be a real day that has happened', () => {
  assert.equal(realDay({ year: 1961, month: 2, day: 28 }, TODAY), true);
  assert.equal(realDay({ year: 1961, month: 2, day: 30 }, TODAY), false);
  assert.equal(realDay({ year: 2024, month: 2, day: 29 }, TODAY), true);
  assert.equal(realDay({ year: 1961, month: 13, day: 1 }, TODAY), false);
  assert.equal(realDay({ year: 1899, month: 1, day: 1 }, TODAY), false);
  assert.equal(realDay({ year: 2026, month: 12, day: 18 }, TODAY), false);
  assert.equal(realDay({ year: NaN, month: 1, day: 1 }, TODAY), false);
});

test('a verified U.S. passport answers the date of birth and citizenship, and nothing else', () => {
  assert.deepEqual(fromPassport({ birthDate: '610305', nationality: 'USA', issuingState: 'USA' }, TODAY), { applicant_date_of_birth: { year: 1961, month: 3, day: 5 }, applicant_citizen_status: YES });
  assert.deepEqual(fromPassport({ birthDate: '100305', nationality: 'USA', issuingState: 'USA' }, TODAY), { applicant_date_of_birth: { year: 2010, month: 3, day: 5 }, applicant_citizen_status: YES });
  assert.deepEqual(fromPassport({ birthDate: '910217', nationality: 'BRA', issuingState: 'BRA' }, TODAY), { applicant_date_of_birth: { year: 1991, month: 2, day: 17 } });
  assert.deepEqual(fromPassport({ birthDate: '<<<<<<', nationality: 'UTO', issuingState: 'USA' }, TODAY), {});
});

test('answers live in memory: a passport’s answer is marked, a person’s own answer replaces it, and clearing forgets both', () => {
  clear();
  remember({ applicant_citizen_status: YES, applicant_date_of_birth: { year: 1961, month: 3, day: 5 } }, false);
  assert.deepEqual(finder().passport.sort(), ['applicant_citizen_status', 'applicant_date_of_birth']);
  answer('applicant_citizen_status', 1);
  assert.deepEqual(finder().passport, ['applicant_date_of_birth']);
  assert.equal(finder().answers.applicant_citizen_status, 1);
  answer('applicant_citizen_status', undefined);
  assert.equal('applicant_citizen_status' in finder().answers, false);
  clear();
  assert.deepEqual(finder().answers, {});
  assert.deepEqual(finder().passport, []);
});

test('an agency page opens only when it is an https page on .gov or .mil', () => {
  assert.equal(opens('https://www.va.gov/disability/eligibility/'), true);
  assert.equal(opens('https://www.militaryonesource.mil/'), true);
  assert.equal(opens('http://www.va.gov/'), false);
  assert.equal(opens('https://va.gov.example.com/'), false);
  assert.equal(opens('https://example.com/?x=.gov/'), false);
  assert.equal(opens('javascript:alert(1)'), false);
  assert.equal(host('https://www.va.gov/disability/eligibility/'), 'va.gov');
  assert.equal(host('https://es.medicare.gov/basics'), 'es.medicare.gov');
});

test('the finder speaks Spanish when the phone does, and every word has a Spanish one', () => {
  assert.equal(found(['es-MX', 'en-US']), 'es');
  assert.equal(found(['fr-FR', 'es-US']), 'es');
  assert.equal(found(['zh-CN']), 'en');
  const en = foundWords('en');
  const es = foundWords('es');
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    assert.equal((en[key].match(/\{\}/g) ?? []).length, (es[key].match(/\{\}/g) ?? []).length, key);
    if (key !== 'inEnglish' && key !== 'by') assert.notEqual(en[key], es[key], key);
  }
  assert.equal(fills('Met {} of {}', 2, 5), 'Met 2 of 5');
  assert.equal(dated('2026-12-17', 'en'), 'December 17, 2026');
  assert.match(dated('2026-12-17', 'es'), /17 de diciembre de 2026/);
  assert.equal(benefitIn('en', 'death', 'no-such-benefit'), null);
});
