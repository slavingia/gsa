import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

import { HARNESS_ONLY } from '../flags';
import { CHOOSE, hold, HOLD_MS } from './hold';

const LOGIN = resolve(__dirname);

test('a hold opens the sample chooser only where the build can switch, and a screen reader can reach it by name', () => {
  assert.equal(hold(false, () => assert.fail('a store build never opens the chooser')), undefined, 'a store build adds nothing to a button');
  let opened = 0;
  const held = hold(true, () => opened++)!;
  assert.equal(held.delayLongPress, HOLD_MS);
  assert.deepEqual(held.accessibilityActions, [{ name: 'longpress', label: CHOOSE }]);
  assert.equal(CHOOSE, 'Choose a sample person');
  held.onLongPress();
  held.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } });
  assert.equal(opened, 1, 'activating the button is its tap, not the chooser');
  held.onAccessibilityAction({ nativeEvent: { actionName: 'longpress' } });
  assert.equal(opened, 2);
});

test('the phone build cannot switch, so its welcome is the store screen with no hold and no harness pickers', () => {
  assert.match(readFileSync(join(LOGIN, 'device.ts'), 'utf8'), /^export const switchable = false;$/m, 'the phone build is never switchable');
  assert.match(readFileSync(join(LOGIN, 'device.web.ts'), 'utf8'), /^export const switchable = true;$/m, 'only the browser harness is');
  const welcome = readFileSync(join(LOGIN, 'app', 'index.tsx'), 'utf8');
  assert.match(welcome, /const held = hold\(switchable, /, 'the hold is gated on switchable');
  assert.match(welcome, /\{choosing \? \(\s*<Samples/, 'the chooser draws only once a hold opened it');
  assert.doesNotMatch(welcome, /<Pick\b|radiogroup|W\.done\.harness/, 'no harness pickers on the welcome');
  for (const press of ['passkey', "() => ask('digitalId')", "() => ask('passport')", 'verify', 'scan']) assert.ok(welcome.includes(`onPress={${press}} held={held}`), `${press} takes the hold`);
  assert.ok(HARNESS_ONLY.includes('src/login/samples.web.tsx'), 'the phone build never reaches the sample people');
  assert.match(readFileSync(join(LOGIN, 'samples.tsx'), 'utf8'), /return null;/, 'the phone build has no sample people to draw');
  assert.equal((readFileSync(join(LOGIN, 'samples.tsx'), 'utf8').match(/return null;/g) ?? []).length, 2, 'nor a footer hint');
  assert.match(welcome, /\{switchable \? <SampleHint /, 'the footer hint is the harness\'s alone');
  const button = readFileSync(join(LOGIN, 'ui.tsx'), 'utf8');
  assert.match(button, /onPress=\{onPress\} \{\.\.\.held\}/, 'Button spreads the hold, which is nothing when the build cannot switch');
});
