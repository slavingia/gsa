import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';

import { FLAGS, HARNESS_ONLY, on, PRODUCTION_EXCLUDED, PRODUCTION_LATER, PRODUCTION_MODULES, PRODUCTION_PENDING, PRODUCTION_ROUTES, profileOf, type Flag } from './flags';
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
  assert.deepEqual(offInConcept.sort(), ['accountAlerts', 'accountClaim', 'americaFont', 'appHandoff', 'askUsai', 'benefitFinder', 'betweenJobs', 'boundActiveAuthentication', 'computerSignIn', 'deviceAttestation', 'deviceKey', 'digitalIal2', 'digitalIdSignIn', 'faceLiveness', 'federalCards', 'formsClient', 'launch', 'medicaidPassport', 'mrzCamera', 'passkey', 'passportSelfie', 'returnAlert', 'satellites', 'sealedFacts', 'selfie', 'shootingStars', 'taxReturns', 'typedForms', 'verifierAgent', 'verifySomeone', 'walletId', 'yourProofs']);
  assert.deepEqual(
    Object.keys(FLAGS).filter((name) => on(name as Flag, 'production')).sort(),
    ['accountAlerts', 'appHandoff', 'boundActiveAuthentication', 'deviceAttestation', 'digitalIal2', 'digitalIdSignIn', 'formsClient', 'mrzCamera', 'passkey', 'passportChip', 'passportSelfie', 'walletId'],
  );
  assert.equal(profileOf(undefined), 'concept');
  assert.equal(profileOf('anything else'), 'concept');
  assert.equal(profileOf('production'), 'production');
});

test('the production profile has only the routes on its list, each behind a flag that is on', () => {
  const names = routeFiles().map((name) => name.replace(/\.tsx?$/, ''));
  assert.deepEqual(names.sort(), [...Object.keys(PRODUCTION_ROUTES), ...Object.keys(PRODUCTION_PENDING)].sort());
  assert.ok(!readdirSync(ROUTES).some((name) => statSync(join(ROUTES, name)).isDirectory()), 'no nested routes or tab groups');
  for (const [route, flag] of Object.entries(PRODUCTION_ROUTES)) assert.ok(on(flag, 'production'), `${route} needs ${flag}`);
  // A route still waiting is off in the store build, and the layout lets nobody reach it unless its flag is on.
  const layout = readFileSync(join(ROUTES, '_layout.tsx'), 'utf8');
  for (const [route, flag] of Object.entries(PRODUCTION_PENDING)) {
    assert.equal(on(flag, 'production'), false, `${route} waits for ${flag}, which a store build leaves off`);
    assert.ok(!(route in PRODUCTION_ROUTES), route);
    assert.match(layout, new RegExp(`<Stack\\.Protected guard=\\{on\\('${flag}'\\)\\}>[\\s\\S]*?<Stack\\.Screen name="${route}"[\\s\\S]*?</Stack\\.Protected>`), `${route} is guarded by ${flag}`);
  }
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
  assert.equal(redirectSystemPath({ path: `https://idp.example/forms/${uuid}`, initial: true }), '/', 'a link to an agency’s form only opens the welcome while Forms is off');
  const config = readFileSync(join(ROOT, 'app.config.ts'), 'utf8');
  assert.match(config, /scheme: undefined/);
  for (const name of routeFiles()) {
    const code = readFileSync(join(ROUTES, name), 'utf8');
    assert.doesNotMatch(code, /useGlobalSearchParams|EXPO_PUBLIC_START_AT/, name);
    if (name !== 'index.tsx') assert.doesNotMatch(code, /useLocalSearchParams/, `${name} reads a parameter`);
  }
  assert.equal(readFileSync(join(ROUTES, 'index.tsx'), 'utf8').match(/params[.[]/g)?.length, 3);
  assert.equal(redirectSystemPath({ path: 'https://idp.example/sign_up/email/confirm?confirmation_token=aB3-_x9Qk2LmN', initial: true }), '/?confirm=aB3-_x9Qk2LmN');
  assert.equal(redirectSystemPath({ path: 'https://idp.example/sign_up/email/confirm?confirmation_token=aB3-_x9Qk2LmN', initial: true }, false, false), '/', 'the store build makes no account with an email, so a confirmation link only opens the welcome');
  const added = 'https://idp.example/add/email/confirm?confirmation_token=aB3-_x9Qk2LmN';
  assert.equal(redirectSystemPath({ path: added, initial: true }, false, false, false, true), '/?added=aB3-_x9Qk2LmN', 'the link that confirms an added email address works with email sign-up off');
  assert.equal(redirectSystemPath({ path: added, initial: true }, false, false, false, false), '/');
  assert.match(config, /path: '\/add\/email\/confirm'/, 'Android opens it in the app');
  for (const path of ['https://idp.example/add/email/confirm?confirmation_token=../account', 'https://idp.example/x/add/email/confirm?confirmation_token=aB3-_x9Qk2LmN', 'https://idp.example/sign_up/email/confirm?confirmation_token=../account', 'https://idp.example/sign_up/email/confirm?confirmation_token=a%2Fb', 'https://idp.example/sign_up/email/confirm']) {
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

test('the store build is let in only by a passkey or a digital ID: no email, no password, no email sign-up', async () => {
  const { asksPassword, closed, closedScreen, doors, EMAIL } = await import('./login/doors');
  assert.deepEqual(doors('production'), ['passkey', 'digitalId']);
  assert.deepEqual(doors('concept'), ['emailSignIn', 'emailSignUp']);
  for (const flag of ['emailSignIn', 'emailSignUp'] as const) assert.equal(on(flag, 'production'), false, flag);
  for (const path of [EMAIL.signIn, EMAIL.signUp, '/sign_up/email/confirm?confirmation_token=aB3-_x9Qk2LmN', '/sign_up/enter_password', '/users/password/new', '/forgot_password', 'https://idp.example/sign_up/enter_email', '/login/two_factor/options']) {
    assert.equal(closed(path, 'production'), true, path);
    assert.equal(closed(path, 'concept'), false, path);
  }
  for (const path of ['/account', '/account/two_factor_authentication', '/verify/phone', '/verify/phone_confirmation', '/webauthn_setup?platform=true', '/verify/by_mail/request_letter', '/app/documents/privacy', '/add/email', '/add/email/verify_email']) assert.equal(closed(path, 'production'), false, path);
  for (const screen of ['sign_in', 'enter_email', 'verify_email', 'enter_password', 'totp', 'sms', 'backup_code', 'options']) assert.equal(closedScreen(screen, 'production'), true, screen);
  for (const screen of ['account', 'methods', 'idv_phone', 'webauthn_setup', 'other']) assert.equal(closedScreen(screen, 'production'), false, screen);

  const opens = (type: string, path = '/login/password') => ({ path, forms: [{ fields: [{ type: 'hidden' }, { type }] }] });
  assert.equal(closed('/login/password', 'production'), false, 'a passkey may open what was verified');
  assert.equal(asksPassword(opens('password'), 'production'), true, 'a password may not');
  assert.equal(asksPassword(opens('hidden'), 'production'), false);
  assert.equal(asksPassword(opens('password'), 'concept'), false);
  assert.equal(asksPassword(opens('password', '/manage/password'), 'production'), false);

  const welcome = readFileSync(join(ROUTES, 'index.tsx'), 'utf8');
  assert.doesNotMatch(welcome, /'\/sign_up|enter\('\/'\)/, 'the welcome names no email page itself: it asks doors.ts');
  assert.match(welcome, /open\.includes\('emailSignIn'\) \?/);
  assert.match(welcome, /open\.includes\('emailSignUp'\) \?/);
  assert.match(welcome, /open\.includes\('passkey'\) \?[\s\S]*testID="welcome-passkey"[\s\S]*open\.includes\('digitalId'\) \?[\s\S]*testID="welcome-digital-id"[\s\S]*testID="welcome-passport"/, 'passkey first, then the digital ID with the passport under it');
  assert.match(welcome, /if \(!confirm \|\| !on\('emailSignUp'\)\) return;/);
  for (const name of routeFiles()) {
    const code = readFileSync(join(ROUTES, name), 'utf8');
    assert.doesNotMatch(code, /['"`]\/sign_up\/enter_email|\/users\/password/, `${name} links an email page`);
  }
  const cold = welcome.slice(welcome.indexOf('{!session ? ('), welcome.indexOf(') : (', welcome.indexOf('{!session ? (')));
  assert.ok(cold.includes('welcome-passkey'));
  assert.doesNotMatch(cold, /disabled=/, 'the cold-open buttons are never disabled: a press with no server says so');
  const page = readFileSync(join(ROUTES, 'page.tsx'), 'utf8');
  assert.match(page, /closed\(target\)/, 'a resume target that is an email form goes back to the welcome');
  assert.match(page, /closedScreen\(page\.screen\)/, 'a page the server drew as an email form is not drawn');
  assert.match(page, /filter\(\(link\) => !closed\(link\.href\)\)/, 'links to email forms are hidden');
});

test('opened cold, the person agrees before a wallet, a chip or the server is asked for anything', () => {
  const welcome = readFileSync(join(ROUTES, 'index.tsx'), 'utf8');
  assert.match(welcome, /onPress=\{\(\) => ask\('digitalId'\)\}/);
  assert.match(welcome, /onPress=\{\(\) => ask\('passport'\)\}/);
  assert.match(welcome, /if \(asking\) return <Consent onAgree=\{agree\}/);
  assert.equal(welcome.match(/\b(digitalId|passportCold)\(\)/g)?.length, 2, 'the ID check starts only from agreeing');
  const consent = readFileSync(join(ROUTES, '..', 'consent.tsx'), 'utf8');
  assert.match(consent, /if \(checked\) return onAgree\(\)/);
  assert.doesNotMatch(consent, /disabled=/, 'the button says what is missing and is never off');
  assert.match(consent, /useState\(false\)/, 'the box starts empty');
});

test('the Social Security number screen masks the number, keeps it in no store and never logs it', () => {
  const code = readFileSync(join(ROUTES, 'ssn.tsx'), 'utf8');
  assert.match(code, /secureTextEntry=\{!shown\}/);
  assert.match(code, /keyboardType="number-pad"/);
  assert.match(code, /accessibilityRole="switch"/);
  assert.doesNotMatch(code, /disabled=/);
  assert.doesNotMatch(code, /console\.|save\(|kept|localStorage|Settings\.set|router\.(push|replace)\([^)]*typed|leaveFor\([^)]*typed/);
  assert.equal(code.match(/setTyped\(''\)/g)?.length, 4, 'the number is cleared on leaving, on every answer, on failure and on Not now');
  assert.equal(PRODUCTION_ROUTES.ssn, 'digitalIal2');
});

test('a passport chip opened cold takes the face step before the Social Security number, and a wallet ID never does', () => {
  assert.equal(PRODUCTION_ROUTES.selfie, 'passportSelfie');
  assert.equal(on('selfie', 'production'), false, 'the hand-off from the website still finishes without a face');
  const passport = readFileSync(join(ROUTES, 'passport.tsx'), 'utf8');
  assert.match(passport, /session\.cold \? on\('passportSelfie'\) : on\('selfie'\)/);
  assert.doesNotMatch(passport, /session\.cold && sent\.next === 'ssn'/, 'a chip read opened cold does not go straight to the number');
  const welcome = readFileSync(join(ROUTES, 'index.tsx'), 'utf8');
  assert.doesNotMatch(welcome, /selfie/, 'the wallet path names no face step');
  const selfie = readFileSync(join(ROUTES, 'selfie.tsx'), 'utf8');
  assert.match(selfie, /evidenceFace/);
  assert.match(selfie, /evidenceSelfie/);
});
