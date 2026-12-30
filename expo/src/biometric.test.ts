import assert from 'node:assert/strict';
import { test } from 'node:test';

import { askPhone, trouble, type Outcome } from './biometric';

const AuthenticationType = { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 } as const;
const SecurityLevel = { NONE: 0, SECRET: 1, BIOMETRIC: 2, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 } as const;

type Asked = { promptMessage?: string; disableDeviceFallback?: boolean; biometricsSecurityLevel?: string; fallbackLabel?: string };

function phone({ types = [AuthenticationType.FACIAL_RECOGNITION] as number[], level = SecurityLevel.BIOMETRIC_STRONG as number, answer = { success: true } as object, throws = false } = {}) {
  const asked: Asked[] = [];
  const auth = {
    AuthenticationType, SecurityLevel,
    supportedAuthenticationTypesAsync: async () => types,
    getEnrolledLevelAsync: async () => level,
    authenticateAsync: async (options: Asked) => {
      asked.push(options);
      if (throws) throw new Error('gone');
      return answer;
    },
  };
  // The fake stands in for the module's shape, which is all askPhone reads.
  return { auth: auth as unknown as Parameters<typeof askPhone>[0], asked };
}

test('an iPhone with Face ID is asked for it, with the reason, and never for its passcode', async () => {
  const { auth, asked } = phone();
  assert.equal(await askPhone(auth, 'ios', 'Sign Form 10-10EZ'), 'passed');
  assert.equal(asked.length, 1);
  assert.equal(asked[0].promptMessage, 'Sign Form 10-10EZ');
  assert.equal(asked[0].disableDeviceFallback, true);
  assert.equal(asked[0].fallbackLabel, '');
  assert.equal(asked[0].biometricsSecurityLevel, 'strong');
});

test('an iPhone with only Touch ID, or an Android phone without a strong biometric, is not asked', async () => {
  const touch = phone({ types: [AuthenticationType.FINGERPRINT] });
  assert.equal(await askPhone(touch.auth, 'ios', 'x'), 'unavailable');
  assert.equal(touch.asked.length, 0);
  for (const level of [SecurityLevel.NONE, SecurityLevel.SECRET, SecurityLevel.BIOMETRIC_WEAK]) {
    const weak = phone({ level, types: [] });
    assert.equal(await askPhone(weak.auth, 'android', 'x'), 'unavailable');
    assert.equal(weak.asked.length, 0);
  }
  const strong = phone({ types: [AuthenticationType.FINGERPRINT] });
  assert.equal(await askPhone(strong.auth, 'android', 'x'), 'passed');
});

test('each way a check ends without passing is named, and none of them passes', async () => {
  const cases: [string, Outcome][] = [
    ['user_cancel', 'cancelled'], ['user_fallback', 'cancelled'], ['system_cancel', 'interrupted'], ['app_cancel', 'interrupted'],
    ['not_enrolled', 'unavailable'], ['not_available', 'unavailable'], ['passcode_not_set', 'unavailable'], ['missing_usage_description', 'unavailable'],
    ['lockout', 'locked'], ['authentication_failed', 'failed'], ['timeout', 'failed'], ['unknown', 'failed'],
  ];
  for (const [error, outcome] of cases) {
    const { auth } = phone({ answer: { success: false, error } });
    assert.equal(await askPhone(auth, 'ios', 'x'), outcome, error);
  }
  assert.equal(await askPhone(phone({ throws: true }).auth, 'ios', 'x'), 'failed');
});

test('a cancel needs no words, and the rest say what to do in the phone’s own names', () => {
  assert.equal(trouble('cancelled', 'ios'), null);
  assert.equal(trouble('interrupted', 'android'), null);
  assert.match(trouble('unavailable', 'ios')!, /Face ID/);
  assert.match(trouble('unavailable', 'android')!, /fingerprint or face/);
  assert.doesNotMatch(trouble('locked', 'android')!, /Face ID/);
  assert.match(trouble('failed', 'ios')!, /Try again/);
});
