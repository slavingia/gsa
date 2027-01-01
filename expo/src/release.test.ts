import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkRelease } from './release';

const PLACEHOLDER = 'com.sahillavingia.login.proposal';
const GOOD = {
  LOGIN_RELEASE: '1',
  APP_PROFILE: 'production',
  EXPO_PUBLIC_APP_PROFILE: 'production',
  EXPO_PUBLIC_LOGIN_SERVER: 'https://idp.example',
  LOGIN_LINK_DOMAIN: 'idp.example',
  LOGIN_BUNDLE_ID: 'gov.example.america',
  LOGIN_ANDROID_PACKAGE: 'gov.example.america',
  LOGIN_BUILD: '7',
};
const run = (env: Record<string, string | undefined>) => () => checkRelease(env, PLACEHOLDER);

test('a build that is not a release is held to nothing', () => {
  assert.doesNotThrow(run({}));
  assert.doesNotThrow(run({ APP_PROFILE: 'production', LOGIN_TRIAL: '1', LOGIN_BUNDLE_ID: PLACEHOLDER }));
});

test('a release with everything GSA supplies passes', () => {
  assert.doesNotThrow(run(GOOD));
  assert.doesNotThrow(run({ ...GOOD, LOGIN_BUILD: undefined }));
});

test('a release is the production profile, in both variables', () => {
  assert.throws(run({ ...GOOD, APP_PROFILE: undefined }), /production profile/);
  assert.throws(run({ ...GOOD, EXPO_PUBLIC_APP_PROFILE: 'concept' }), /production profile/);
});

test('a release stops without each required value', () => {
  for (const key of ['EXPO_PUBLIC_LOGIN_SERVER', 'LOGIN_LINK_DOMAIN', 'LOGIN_BUNDLE_ID', 'LOGIN_ANDROID_PACKAGE']) {
    assert.throws(run({ ...GOOD, [key]: undefined }), new RegExp(key), key);
    assert.throws(run({ ...GOOD, [key]: '' }), new RegExp(key), key);
  }
});

test('a release talks to an https server only', () => {
  for (const server of ['http://idp.example', 'idp.example', 'http://127.0.0.1:4380']) assert.throws(run({ ...GOOD, EXPO_PUBLIC_LOGIN_SERVER: server }), /https/, server);
});

test('a release never carries the personal placeholder identifier', () => {
  assert.throws(run({ ...GOOD, LOGIN_BUNDLE_ID: PLACEHOLDER }), /placeholder/);
  assert.throws(run({ ...GOOD, LOGIN_ANDROID_PACKAGE: PLACEHOLDER }), /placeholder/);
});

test('a release is never a local, trial or liveness-test build', () => {
  for (const key of ['LOGIN_ALLOW_LOCAL', 'EXPO_PUBLIC_LOGIN_ALLOW_LOCAL', 'LOGIN_TRIAL', 'EXPO_PUBLIC_LOGIN_TRIAL', 'LOGIN_FACE_LIVENESS', 'EXPO_PUBLIC_LOGIN_FACE_LIVENESS']) {
    assert.throws(run({ ...GOOD, [key]: '1' }), /local, trial or liveness-test/, key);
  }
});

test('a release cannot turn on verifier agents before the pilot is agreed', () => {
  assert.throws(run({ ...GOOD, EXPO_PUBLIC_LOGIN_VERIFIER_AGENT: '1' }), /verifier agents/);
  assert.throws(run({ ...GOOD, EXPO_PUBLIC_LOGIN_HOSTED_FORMS: '1' }), /turn on Forms/);
});

test('the build number is a positive whole number', () => {
  for (const build of ['0', '-1', '1.5', 'abc', '', '01', '1 ']) assert.throws(run({ ...GOOD, LOGIN_BUILD: build }), /LOGIN_BUILD/, JSON.stringify(build));
});

const context = () => ({ config: { name: 'x', slug: 'x' }, projectRoot: ".", staticConfigPath: null, packageJsonPath: null }) as never;

test('app.config.ts holds a release to the same checks', async () => {
  const saved = { ...process.env };
  try {
    const { default: make } = await import('../app.config');
    Object.assign(process.env, GOOD);
    const built = make(context());
    assert.equal(built.ios?.bundleIdentifier, 'gov.example.america');
    assert.equal(built.ios?.buildNumber, '7');
    assert.equal(built.android?.versionCode, 7);
    process.env.LOGIN_BUNDLE_ID = PLACEHOLDER;
    assert.throws(() => make(context()), /placeholder/);
    process.env.LOGIN_BUNDLE_ID = 'gov.example.america';
    process.env.APP_PROFILE = '';
    process.env.EXPO_PUBLIC_APP_PROFILE = '';
    assert.throws(() => make(context()), /production profile/);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});
