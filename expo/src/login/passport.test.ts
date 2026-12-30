import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';

import { readSample } from '../chip';
import { activeChallenge, evidenceFrom, type Evidence } from '../chip/evidence';
import { SAMPLE_ANCHOR } from '../chip/sample';
import type { CloneCheck } from '../chip/reader';
import { ChipError } from '../chip/session';
import { reportOf, SHAPE, type Report } from './diagnostics';
import { covers, LIMIT, NEXT, refused, shown, shownFor, type Fault, type Kind } from './failures';
import { handoff, older } from './handoff';
import { fetchTransport } from './http';
import { pinned, pinnedAndroid } from '../../plugins/pins';
import { classify, emulate, faultIn } from './reader.web';
import { trialTransport, tryAttest } from './trial';
import { ServerError, type Request, type Response } from './wire';
import { EN, language } from './words';

const UUID = '3f2b8c1e-6a4d-4e0b-9c57-1d2e3f4a5b6c';
const EMPTY_EVIDENCE: Evidence = { nonce: 'n', sod: '', data_groups: {}, device: { access: 'BAC', clone_checks: [] } };
const json = (request: Request, status: number, body: unknown): Response => ({ url: request.url, status, body: JSON.stringify(body) });

test('a verification call that is redirected is stopped, and its body is not sent on', async () => {
  let elsewhere = 0;
  const other = createServer((_request, response) => {
    elsewhere += 1;
    response.end('{}');
  });
  await new Promise<void>((done) => other.listen(0, '127.0.0.1', done));
  const away = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
  const server = createServer((_request, response) => {
    response.writeHead(307, { Location: `${away}/api/verify/passport_chip` });
    response.end();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const app = handoff(base, fetchTransport);
    await assert.rejects(app.chip(UUID), (error: ServerError) => error.code === 'left_origin');
    await assert.rejects(app.submit(UUID, EMPTY_EVIDENCE), (error: ServerError) => error.code === 'left_origin');
    assert.equal(elsewhere, 0);
    const followed = handoff(base, async () => ({ url: `${away}/api/verify/passport_chip`, status: 200, body: '{"nonce":"n"}', redirected: true }));
    await assert.rejects(followed.chip(UUID), (error: ServerError) => error.code === 'left_origin');
  } finally {
    server.close();
    other.close();
  }
});

test('a question is asked again after a dropped connection or a gateway error, and evidence is never sent twice', async () => {
  const waits: number[] = [];
  const pause = async (ms: number) => void waits.push(ms);
  let calls = 0;
  const flaky = handoff('https://idp.example', async (request) => {
    calls += 1;
    if (calls === 1) throw new ServerError('network', 'down');
    if (calls === 2) return json(request, 503, {});
    return json(request, 200, { nonce: 'n' });
  }, { pause });
  assert.equal((await flaky.chip(UUID))?.nonce, 'n');
  assert.deepEqual([calls, waits], [3, [400, 1200]]);

  let down = 0;
  const dead = handoff('https://idp.example', async () => {
    down += 1;
    throw new ServerError('network', 'down');
  }, { pause });
  await assert.rejects(dead.chip(UUID), (error: ServerError) => error.code === 'network');
  assert.equal(down, 3);

  let posts = 0;
  const once = handoff('https://idp.example', async (request) => {
    if (request.method === 'POST') posts += 1;
    throw new ServerError('network', 'down');
  }, { pause });
  await assert.rejects(once.submit(UUID, EMPTY_EVIDENCE));
  assert.equal(posts, 1);
});

test('gateway errors exhaust the two waits for a question and never repeat a submission', async () => {
  for (const status of [502, 503, 504]) {
    const calls: string[] = [];
    const waits: number[] = [];
    const app = handoff('https://idp.example', async (request) => {
      calls.push(request.method);
      return json(request, status, {});
    }, { pause: async (ms) => void waits.push(ms) });
    await assert.rejects(app.chip(UUID), { code: 'server' });
    await assert.rejects(app.submit(UUID, EMPTY_EVIDENCE), { code: 'server' });
    assert.deepEqual(calls, ['GET', 'GET', 'GET', 'POST']);
    assert.deepEqual(waits, [400, 1200]);
  }
});

test('the app names its version and language, and reads the gate on any answer', async () => {
  let seen: Record<string, string> = {};
  const app = handoff('https://idp.example', async (request) => {
    seen = request.headers ?? {};
    return json(request, 200, { nonce: 'n', app: { available: true, minimum_version: '2.0' } });
  }, { version: '1.9.3', language: 'es-US, en;q=0.5' });
  await assert.rejects(app.chip(UUID), (error: ServerError) => error.code === 'update');
  assert.equal(seen['X-Login-App-Version'], '1.9.3');
  assert.equal(seen['Accept-Language'], 'es-US, en;q=0.5');
  const gone = handoff('https://idp.example', async (request) => json(request, 503, { error: 'unavailable' }), { version: '1.0.0', pause: async () => {} });
  const lured = handoff('https://idp.example', async (request) => json(request, 426, { error: 'upgrade_required', store_url: 'https://apps.apple.com.evil.example/x' }), { version: '1.0.0' });
  await assert.rejects(lured.chip(UUID), (error: ServerError) => error.code === 'update' && error.link === undefined);
  const stores = { error: 'upgrade_required', store_url: 'https://apps.apple.com/app/x', store_urls: { ios: 'https://apps.apple.com/app/x', android: 'https://play.google.com/store/apps/details?id=x' } };
  const onAndroid = handoff('https://idp.example', async (request) => json(request, 426, stores), { version: '1.0.0', platform: 'android' });
  await assert.rejects(onAndroid.chip(UUID), (error: ServerError) => error.link === 'https://play.google.com/store/apps/details?id=x');
  const onIphone = handoff('https://idp.example', async (request) => json(request, 426, stores), { version: '1.0.0', platform: 'ios' });
  await assert.rejects(onIphone.chip(UUID), (error: ServerError) => error.link === 'https://apps.apple.com/app/x');
  const onlyApple = handoff('https://idp.example', async (request) => json(request, 426, { error: 'upgrade_required', store_url: 'https://apps.apple.com/app/x' }), { version: '1.0.0', platform: 'android' });
  await assert.rejects(onlyApple.chip(UUID), (error: ServerError) => error.code === 'update' && error.link === undefined);
  await assert.rejects(gone.chip(UUID), (error: ServerError) => error.code === 'unavailable');
  const told = handoff('https://idp.example', async (request) => json(request, 422, { verified: false, error: 'nonce', app: { available: false } }), { version: '1.0.0' });
  await assert.rejects(told.submit(UUID, EMPTY_EVIDENCE), (error: ServerError) => error.code === 'unavailable');
  assert.deepEqual([older('1.0.0', '1.0.1'), older('1.10.0', '1.9.9'), older('2', '2.0.0'), older('x', '1.0.0')], [true, false, false, false]);
});

test('every failure has a title, a line and a next step, and three in a row send the person to the website', () => {
  const kinds = Object.keys(NEXT) as Kind[];
  assert.deepEqual(kinds.sort(), Object.keys(EN.failure).sort());
  for (const kind of kinds) {
    const said = shownFor(kind);
    assert.ok(said.title.length > 3 && said.title.split(' ').length <= 5, kind);
    assert.ok(said.line.length > 3 && said.line.length <= 50, kind);
    assert.ok(EN.next[said.next]);
  }
  const fixed = (fault: Fault) => () => fault;
  assert.equal(shown(new Error('x'), fixed('cancelled')), null);
  assert.equal(shown(new Error('x'), fixed('moved'), 1)?.kind, 'moved');
  assert.equal(shown(new Error('x'), fixed('moved'), LIMIT)?.kind, 'stuck');
  assert.equal(shown(new Error('x'), fixed('unreadable'), LIMIT)?.kind, 'unreadable');
  assert.equal(shown(new ServerError('network', 'n'), fixed('moved'))?.next, 'back');
  assert.equal(shown(new ServerError('unavailable', 'n'), fixed('moved'))?.next, 'website');
  const update = new ServerError('update', 'n');
  assert.equal(shown(update, fixed('moved'))?.next, 'website');
  update.link = 'https://apps.apple.com/us/app/example/id0';
  assert.equal(shown(update, fixed('moved'))?.next, 'update');
  assert.equal(shown(update, fixed('moved'))?.line, EN.passport.update);
  for (const [code, [title, line]] of Object.entries(EN.linkFailure)) {
    assert.deepEqual(shown(new ServerError(code, 'Gone.'), fixed('moved')), { kind: 'ended', title, line, next: 'website' });
  }
});

test('passport refusals name the problem and lead to the website', () => {
  for (const code of Object.keys(EN.refused).filter((key) => !/^(selfie_|digital_id|passkey)/.test(key))) {
    const message = refused(code);
    assert.equal(message.next, 'website');
    assert.ok(message.title.split(' ').length <= 5, code);
    if (code !== 'unknown') assert.notEqual(message.title, EN.chipRefusal.unknown, code);
  }
  assert.equal(refused('copy_check_unavailable').title, 'Can’t use this passport');
  assert.deepEqual(refused('new_reason'), refused('unknown'));
});

test('each fault in the emulated chip comes out as the failure it stands for', async () => {
  const faults: Fault[] = ['wrong_key', 'moved', 'not_found', 'unreadable', 'busy', 'cancelled'];
  for (const name of faults) {
    const error = await emulate(name).then(
      () => null,
      (thrown: unknown) => thrown,
    );
    assert.ok(error, name);
    assert.equal(classify(error), name);
    if (name === 'wrong_key') assert.ok(error instanceof ChipError);
  }
  assert.equal((await emulate(null)).genuine, true);
  assert.equal(faultIn('?document-capture-session=x&fault=moved', true), 'moved');
  assert.equal(faultIn('?fault=moved', false), null);
  assert.equal(faultIn('?fault=nonsense', true), null);
});

const keys = (value: unknown, at = '', found: Record<string, Set<string>> = {}) => {
  if (Array.isArray(value)) for (const item of value) keys(item, at, found);
  else if (value && typeof value === 'object') {
    for (const [name, inner] of Object.entries(value)) {
      if (at === 'ms') continue;
      (found[at] ??= new Set()).add(name);
      keys(inner, at ? `${at}.${name}` : name, found);
    }
  }
  return found;
};

test('the result file for a real read holds no personal data and nothing outside its list of fields', async () => {
  const read = await readSample({ activeChallenge: activeChallenge('nonce') });
  const report: Report = reportOf({ app: { version: '1.0.0', platform: 'ios', os: '26.1', trial: true }, lines: { source: 'camera', ms: 3120.4 }, attempts: 2, errors: ['moved', 'Ana Lima'], ms: { opening: 812.2, photo: 4100, 'XS0000000': 4 }, read, inDate: true, attest: { supported: true, enrolled: true, asserted: true, ms: 640 }, outcome: 'verified' });
  const text = JSON.stringify(report);
  for (const personal of [read.mrz.surname, read.mrz.givenNames, read.mrz.documentNumber, read.mrz.birthDate, read.mrz.expiryDate, read.mrz.issuingState, read.passive.signer, 'Sample Country', 'SAMPLE CITY']) assert.ok(personal && !text.includes(personal), personal);
  const found = keys(report);
  for (const [at, names] of Object.entries(found)) assert.deepEqual([...names].sort(), [...(SHAPE[at] ?? [])].sort(), at || 'top');
  assert.deepEqual(report.errors, ['moved']);
  assert.deepEqual(report.ms, { opening: 812, photo: 4100 });
  assert.equal(report.access?.method, 'PACE');
  assert.deepEqual(report.clone_checks?.map((c) => c.ok), [true, true]);
  assert.equal(report.passive?.hashes_ok, true);
  assert.ok(text.length < 2500);
  const failed = reportOf({ app: report.app, lines: { source: 'typed', ms: null }, attempts: 1, errors: ['wrong_key'], ms: {}, read: null, inDate: null, attest: null, outcome: 'failed:wrong_key' });
  assert.deepEqual([failed.access, failed.passive, failed.outcome], [null, null, 'failed:wrong_key']);
});

test('the trial build plays the server’s checks on the phone and sends nothing anywhere', async () => {
  const trial = handoff('https://trial.invalid', trialTransport(() => [SAMPLE_ANCHOR]), { version: '1.0.0' });
  const asked = await trial.begin(UUID);
  assert.deepEqual([asked.chip, asked.wallets, asked.hint], [true, { apple: false, openid4vp: null }, 'this trial build']);
  const evidence = evidenceFrom(await readSample({ activeChallenge: activeChallenge(asked.nonce) }), asked.nonce);
  assert.deepEqual(await trial.submit(UUID, evidence), { verified: true, next: null });
  const replay = await trial.submit(UUID, evidence);
  assert.equal(replay.verified === false && replay.code, 'nonce');

  const strange = handoff('https://trial.invalid', trialTransport(() => []));
  const again = await strange.chip(UUID);
  const unknown = await strange.submit(UUID, evidenceFrom(await readSample({ activeChallenge: activeChallenge(again!.nonce) }), again!.nonce));
  assert.equal(unknown.verified === false && unknown.code, 'untrusted');

  const next = await trial.chip(UUID);
  const unbound = await trial.submit(UUID, evidenceFrom(await readSample(), next!.nonce));
  assert.equal(unbound.verified === false && unbound.code, 'active_authentication');

  const last = await trial.chip(UUID);
  const whole = evidenceFrom(await readSample({ activeChallenge: activeChallenge(last!.nonce) }), last!.nonce);
  const bare: Evidence = { ...whole, data_groups: { '1': whole.data_groups['1'] }, active_authentication: undefined, device: { access: 'BAC', clone_checks: [] } };
  assert.deepEqual(await trial.submit(UUID, bare), { verified: true, next: null });

  assert.deepEqual(await tryAttest(null), { supported: false, enrolled: null, asserted: null, ms: null });
  const works = await tryAttest({ platform: 'ios', enrol: async () => ({ keyId: 'k', attestation: 'a' }), assert: async () => 's' });
  assert.deepEqual([works.supported, works.enrolled, works.asserted], [true, true, true]);
  const limited = await tryAttest({ platform: 'ios', enrol: async () => Promise.reject(new Error('limit')), assert: async () => 's' });
  assert.deepEqual([limited.enrolled, limited.asserted], [false, null]);
});

test('the passport screens take every sentence from the catalogue, and nothing on the path logs', () => {
  const root = join(__dirname, '..');
  for (const name of ['passport', 'index', 'selfie', 'done']) {
    const screen = readFileSync(join(root, `login/app/${name}.tsx`), 'utf8').replace(/^const ACTS = .*$/m, '');
    assert.deepEqual(screen.match(/(title|line|label|hint|alert|accessibilityLabel)="(?!Browser harness)[^"]*"/g) ?? [], [], name);
    assert.deepEqual(screen.match(/'[A-Z][a-z]+ [a-z][^']*'/g) ?? [], [], name);
    assert.deepEqual(screen.match(/>(?!Browser harness<)[A-Z][a-z]+ [a-z][^<{]*</g) ?? [], [], name);
  }
  for (const folder of ['login', 'login/app', 'chip']) {
    for (const name of readdirSync(join(root, folder))) {
      if (!/\.tsx?$/.test(name) || /\.test\.ts$/.test(name)) continue;
      assert.equal(/\bconsole\.\w+\(/.test(readFileSync(join(root, folder, name), 'utf8')), false, `${folder}/${name} logs`);
    }
  }
  assert.equal(language(['es-US', 'fr']), 'en');
  assert.equal(language(['en-GB']), 'en');
});

test('the cover is drawn whenever the app is not in front, except while the system’s own chip sheet is up', () => {
  assert.deepEqual([covers('inactive', false), covers('background', false), covers('active', false), covers('inactive', true)], [true, true, false, false]);
});

const PIN_A = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const PIN_B = 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=';

test('pins are certificate authorities, never fewer than two, and only for the one https host', () => {
  assert.equal(pinned('https://idp.example', undefined), null);
  assert.deepEqual(pinned('https://idp.example:8443/x', `${PIN_A}, ${PIN_B}`), { 'idp.example': { NSIncludesSubdomains: false, NSPinnedCAIdentities: [{ 'SPKI-SHA256-BASE64': PIN_A }, { 'SPKI-SHA256-BASE64': PIN_B }] } });
  assert.throws(() => pinned('https://idp.example', PIN_A), /at least two/);
  assert.throws(() => pinned('https://idp.example', `${PIN_A},${PIN_A}`), /at least two/);
  assert.throws(() => pinned('http://127.0.0.1:4380', `${PIN_A},${PIN_B}`), /https/);
  assert.throws(() => pinned('https://idp.example', `${PIN_A},sha256/nope`), /base64/);
});

test('Android gets the same pins as a network security config, under the same rules', () => {
  assert.equal(pinnedAndroid('https://idp.example', undefined), null);
  const xml = pinnedAndroid('https://idp.example:8443/x', `${PIN_A}, ${PIN_B}`)!;
  assert.deepEqual([...xml.matchAll(/<pin digest="SHA-256">([^<]+)<\/pin>/g)].map((pin) => pin[1]), [PIN_A, PIN_B]);
  assert.deepEqual(xml.match(/<domain includeSubdomains="false">([^<]+)<\/domain>/g), ['<domain includeSubdomains="false">idp.example</domain>']);
  assert.equal(xml.match(/cleartextTrafficPermitted="false"/g)?.length, 2);
  assert.equal(/expiration=|<trust-anchors|<debug-overrides/.test(xml), false);
  assert.throws(() => pinnedAndroid('https://idp.example', PIN_A), /at least two/);
  assert.throws(() => pinnedAndroid('http://127.0.0.1:4380', `${PIN_A},${PIN_B}`), /https/);
  assert.throws(() => pinnedAndroid('https://idp.example', `${PIN_A},sha256/nope`), /base64/);
});

const COPY_CHECKS: CloneCheck['method'][] = ['Active Authentication', 'Chip Authentication', 'Chip Authentication mapping'];

test('the app names a copy check only as the server’s list does', async () => {
  const source = readFileSync(join(__dirname, '..', 'chip/reader.ts'), 'utf8');
  const written = [...source.matchAll(/method: '([^']+)', ok/g)].map((found) => found[1]);
  assert.ok(written.length >= 3);
  assert.deepEqual([...new Set(written)].sort(), [...COPY_CHECKS].sort());
  const sent = evidenceFrom(await readSample({ activeChallenge: activeChallenge('n') }), 'n').device.clone_checks;
  assert.ok(sent.length > 0);
  for (const check of sent) assert.ok((COPY_CHECKS as string[]).includes(check.method), check.method);
});

test('every way the face step can be refused has a title of its own', () => {
  const codes = Object.keys(EN.refused).filter((code) => code.startsWith('selfie_'));
  assert.deepEqual(Object.keys(EN.faceRefused).sort(), codes.sort());
  assert.equal(new Set(Object.values(EN.faceRefused)).size, codes.length);
  for (const title of Object.values(EN.faceRefused)) assert.ok(title.split(' ').length <= 4, title);
});
