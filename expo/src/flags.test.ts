import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';

import { FLAGS, HARNESS_ONLY, on, PRODUCTION_EXCLUDED, PRODUCTION_LATER, PRODUCTION_MODULES, PRODUCTION_ROUTES, profileOf, type Flag } from './flags';
import { ABOUT, PROFILES } from './profiles';

const ROOT = resolve(__dirname, '..');
const ROUTES = join(ROOT, PROFILES.production.routes);

const routeFiles = () => readdirSync(ROUTES).filter((name) => /\.tsx?$/.test(name));

function resolveImport(from: string, spec: string, web: boolean): string[] {
  const base = resolve(dirname(from), spec);
  const found: string[] = [];
  const platform = (web ? ['.web.ts', '.web.tsx'] : ['.native.ts', '.native.tsx', '.ios.ts', '.ios.tsx', '.android.ts', '.android.tsx']).filter((end) => existsSync(base + end));
  for (const end of platform.length && web ? platform : [...platform, '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    if (existsSync(base + end)) found.push(base + end);
  }
  if (existsSync(base) && statSync(base).isFile()) found.push(base);
  return found;
}

function reach(entries: string[], web: boolean) {
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    const code = readFileSync(file, 'utf8');
    const specs = [...code.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"](\.[^'"]+)['"]/gm), ...code.matchAll(/^\s*import\s+['"](\.[^'"]+)['"]/gm), ...code.matchAll(/(?:require|import)\(\s*['"](\.[^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    for (const spec of specs) {
      const targets = resolveImport(file, spec, web);
      assert.ok(targets.length, `${relative(ROOT, file)} imports ${spec}, which was not found`);
      queue.push(...targets);
    }
  }
  return [...seen].map((file) => relative(ROOT, file)).sort();
}

test('every flag says what it is in both profiles, and the concept keeps what it had', () => {
  for (const [name, flag] of Object.entries(FLAGS)) {
    assert.equal(typeof flag.concept, 'boolean', name);
    assert.equal(typeof flag.production, 'boolean', name);
    assert.ok(ABOUT[name as Flag].length > 10, name);
  }
  const offInConcept = Object.keys(FLAGS).filter((name) => !on(name as Flag, 'concept'));
  assert.deepEqual(offInConcept.sort(), ['accountAlerts', 'accountClaim', 'americaFont', 'appHandoff', 'askUsai', 'benefitFinder', 'betweenJobs', 'boundActiveAuthentication', 'computerSignIn', 'deviceAttestation', 'deviceKey', 'faceLiveness', 'federalCards', 'formsClient', 'launch', 'medicaidPassport', 'mrzCamera', 'passkey', 'returnAlert', 'satellites', 'sealedFacts', 'selfie', 'shootingStars', 'verifySomeone', 'walletId', 'yourProofs']);
  assert.deepEqual(
    Object.keys(FLAGS).filter((name) => on(name as Flag, 'production')).sort(),
    ['accountAlerts', 'appHandoff', 'benefitFinder', 'boundActiveAuthentication', 'createAccount', 'deviceAttestation', 'formsClient', 'mrzCamera', 'passkey', 'passportChip', 'selfie', 'signIn', 'walletId'],
  );
  assert.equal(profileOf(undefined), 'concept');
  assert.equal(profileOf('anything else'), 'concept');
  assert.equal(profileOf('production'), 'production');
});

test('the production profile has only the routes on its list, each behind a flag that is on', () => {
  const names = routeFiles().map((name) => name.replace(/\.tsx?$/, ''));
  assert.deepEqual(names.sort(), Object.keys(PRODUCTION_ROUTES).sort());
  assert.ok(!readdirSync(ROUTES).some((name) => statSync(join(ROUTES, name)).isDirectory()), 'no nested routes or tab groups');
  for (const [route, flag] of Object.entries(PRODUCTION_ROUTES)) assert.ok(on(flag, 'production'), `${route} needs ${flag}`);
});

test('a link from outside opens the first screen, and only a hand-off link carries anything in', async () => {
  const { redirectSystemPath } = await import('./login/app/+native-intent');
  const uuid = '3f2b8c1e-6a4d-4e0b-9c57-1d2e3f4a5b6c';
  assert.equal(redirectSystemPath({ path: `https://idp.example/verify/passport_chip?document-capture-session=${uuid}`, initial: true }), `/?document-capture-session=${uuid}`);
  for (const path of ['/', '/wallet', '/passport', 'https://idp.example/account', `https://idp.example/account?document-capture-session=${uuid}`, 'https://idp.example/verify/passport_chip?document-capture-session=../../account', 'walletconcept://chip?read=sample']) {
    assert.equal(redirectSystemPath({ path, initial: false }), '/', path);
  }
  const { inbox } = await import('./login/push/inbox');
  const notice = '/notice/sign_in/n1n2n3n4n5n6n7n8';
  assert.equal(redirectSystemPath({ path: notice, initial: false }, false), '/');
  assert.equal(inbox().notice, null);
  assert.equal(redirectSystemPath({ path: notice, initial: true }, true), '/notices');
  assert.deepEqual(inbox().notice, { kind: 'sign_in', id: 'n1n2n3n4n5n6n7n8' });
  assert.equal(inbox().locked, true);
  assert.equal(redirectSystemPath({ path: 'https://idp.example/notice/sign_in/../../account', initial: false }, true), '/');
  const config = readFileSync(join(ROOT, 'app.config.ts'), 'utf8');
  assert.match(config, /scheme: undefined/);
  for (const name of routeFiles()) {
    const code = readFileSync(join(ROUTES, name), 'utf8');
    assert.doesNotMatch(code, /useGlobalSearchParams|EXPO_PUBLIC_START_AT/, name);
    if (name !== 'index.tsx') assert.doesNotMatch(code, /useLocalSearchParams/, `${name} reads a parameter`);
  }
  assert.equal(readFileSync(join(ROUTES, 'index.tsx'), 'utf8').match(/params[.[]/g)?.length, 2);
  assert.equal(redirectSystemPath({ path: 'https://idp.example/sign_up/email/confirm?confirmation_token=aB3-_x9Qk2LmN', initial: true }), '/?confirm=aB3-_x9Qk2LmN');
  for (const path of ['https://idp.example/sign_up/email/confirm?confirmation_token=../account', 'https://idp.example/sign_up/email/confirm?confirmation_token=a%2Fb', 'https://idp.example/sign_up/email/confirm']) {
    assert.equal(redirectSystemPath({ path, initial: true }), '/', path);
  }
});

test('the phone build reaches only the modules on its list: no wallet, no sign-in forms, no emulated chip', () => {
  const entries = routeFiles().map((name) => join(ROUTES, name));
  const allowed = (file: string) => PRODUCTION_MODULES.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
  const later = (file: string) => PRODUCTION_LATER.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
  const phone = reach(entries, false);
  assert.deepEqual(phone.filter((file) => !allowed(file)), []);
  assert.deepEqual(phone.filter((file) => PRODUCTION_EXCLUDED.includes(file) || later(file)), []);
  for (const banned of ['src/profiles.ts', 'src/store.ts', 'src/data.ts', 'src/scenarios.ts', 'src/idp/client.ts', 'src/idp/mock-inbox.tsx']) assert.ok(!phone.includes(banned), banned);
  assert.ok(!phone.some((file) => /^(login|america|irs)\//.test(file)), 'no concept route');
  assert.deepEqual(phone.filter((file) => HARNESS_ONLY.includes(file)), []);
  assert.ok(phone.includes('src/chip/nfc.ts') && phone.includes('src/login/handoff.ts') && phone.includes('src/login/attested.ts'));

  const harness = reach(entries, true);
  assert.deepEqual(harness.filter((file) => !allowed(file) || later(file)), []);
  assert.ok(harness.includes('src/chip/index.ts'), 'the browser harness reads the emulated chip');
  assert.ok(!harness.includes('src/chip/nfc.ts'));
});
