import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PERSONAS } from '../data';
import { sampleFiles } from '../records/files';
import { fill, FORMS, formsFor } from './forms';

test('a form is offered only to someone whose records can fill all of it', () => {
  const offered = (id: keyof typeof PERSONAS) => formsFor(sampleFiles(PERSONAS[id])).map((f) => f.id);
  assert.deepEqual(offered('jordan'), ['va-health', 'ssa-card']);
  assert.deepEqual(offered('casey'), ['ssa-card']);
  for (const person of Object.values(PERSONAS)) {
    const files = sampleFiles(person);
    for (const form of formsFor(files)) {
      const rows = fill(form, person, files, person.identity.currentAddress);
      assert.equal(rows.length, form.filled.length, `${person.id} ${form.id}`);
      assert.ok(rows.every((r) => !r.value.includes('undefined')), form.id);
    }
  }
});

test('the filled answers are what the agencies have on file', () => {
  const { jordan } = PERSONAS;
  assert.deepEqual(fill(FORMS[0], jordan, sampleFiles(jordan), '1 Test Ln').map((r) => r.value),
    ['Jordan Rivera', jordan.born, '1 Test Ln', 'Navy, Sep 1, 2008 to Aug 31, 2014', 'Honorable', '40%']);
});

test('no form asks for a Social Security number, and each names a way without the app', () => {
  for (const form of FORMS) {
    assert.doesNotMatch(JSON.stringify([form.filled.map((f) => f.title), form.questions]), /social security number|ssn|password/i);
    assert.match(form.otherWays, /by phone/);
    assert.ok(form.questions.every((q) => q.choices.length > 1));
  }
});
