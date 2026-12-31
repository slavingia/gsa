import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';

import { ConfigError, configFrom, createGateway, HEADERS, verifyAssertion } from '../../gateway/core.mjs';
import { makeKeys as gatewayKeys } from '../../gateway/keys.mjs';
import { MockLogin } from '../../gateway/mock-login.mjs';
import { handler } from '../../gateway/server.mjs';
import { makeKeys, openAll, openClaim, sealClaim } from './claims.mjs';
import { backup } from './server.mjs';

// The whole thing over HTTP: the gateway, the claim system and the backup form each on a port of its own.
const ISSUER = 'https://idp.mock.example';
const CLIENT = 'urn:gov:gsa:openidconnect.profiles:sp:sso:sample:claims';
const NOW = Date.parse('2026-12-29T20:00:00Z');
const TOKEN = 'the-backup-token';
const theirs = await gatewayKeys({ now: new Date(NOW) });
const { reading, writing } = makeKeys();
const servers = [];
const listen = (serve) => new Promise((done) => {
  const server = http.createServer(serve).listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`));
  servers.push(server);
});

let clock = NOW;
let kept = [];
let fail = false;
let seen = [];
let serve;
let form;
let mock;
const at = {};

const env = (extra = {}) => ({
  GATEWAY_PUBLIC_ORIGIN: at.gate, GATEWAY_ORIGIN: at.claims, GATEWAY_ISSUER: ISSUER, GATEWAY_CLIENT_ID: CLIENT, GATEWAY_CLIENT_KEY: theirs.clientKey,
  GATEWAY_ASSERTION_KEY: theirs.assertionKey, GATEWAY_SECRET: theirs.secret, GATEWAY_DEFAULT: 'verified', GATEWAY_ORIGIN_TOKEN: 'the-claim-system-token',
  GATEWAY_VERIFIED_SCOPES: 'openid email profile:name', GATEWAY_STANDBY_ORIGIN: at.backup, GATEWAY_STANDBY_RULES: '/=public, /unverified=public',
  GATEWAY_STANDBY_ORIGIN_TOKEN: TOKEN, ...extra,
});
let gateway;
async function turn(extra) {
  gateway = await createGateway(configFrom(env(extra)), { fetcher: mock.fetch, now: () => clock });
  serve = handler(gateway);
}
const DOWN = { GATEWAY_STANDBY: '1' };

before(async () => {
  at.gate = await listen((req, res) => serve(req, res));
  at.claims = await listen((req, res) => { seen.push(req.headers); res.end('the claim system'); });
  at.backup = await listen((req, res) => { seen.push(req.headers); return form(req, res); });
});
after(() => servers.forEach((s) => { s.closeAllConnections(); s.close(); }));
beforeEach(async () => {
  [clock, kept, fail, seen] = [NOW, [], false, []];
  mock = await new MockLogin({ issuer: ISSUER, now: () => clock, clients: { [CLIENT]: { certificate: theirs.certificate, redirectUris: [`${at.gate}/_login/callback`], logoutUris: [`${at.gate}/_login/signed-out`], verification: true } } }).ready();
  form = backup({ publicOrigin: at.gate, keysUrl: `${at.gate}/_login/keys`, originToken: TOKEN, writing, unchecked: 3, now: () => clock, keep: (line) => { if (fail) throw new Error('disk full'); kept.push(line); } });
  await turn(DOWN);
});

/** A browser that keeps cookies and follows a sign-in out to the mock and back. */
function browser() {
  const jar = new Map();
  const ask = async (path, init = {}) => {
    const answer = await fetch(at.gate + path, { redirect: 'manual', ...init, headers: { accept: 'text/html', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...init.headers } });
    for (const line of answer.headers.getSetCookie()) {
      const [, name, value] = line.match(/^([^=]+)=([^;]*)/);
      if (value) jar.set(name, value); else jar.delete(name);
    }
    return answer;
  };
  const open = async (path) => {
    let answer = await ask(path);
    for (let i = 0; i < 6 && [302, 303].includes(answer.status); i++) {
      const to = new URL(answer.headers.get('location'), at.gate);
      const back = to.origin === ISSUER ? new URL((await mock.handle(new Request(to))).headers.get('location')) : to;
      answer = await ask(back.pathname + back.search);
    }
    return { status: answer.status, text: await answer.text() };
  };
  const post = async (path, fields, headers = {}) => {
    const answer = await ask(path, { method: 'POST', body: new URLSearchParams(fields), headers: { origin: at.gate, ...headers } });
    return { status: answer.status, text: await answer.text() };
  };
  return { ask, open, post };
}
const GOOD = { employer: 'Snowbasin Resort', last: '2026-12-23', why: 'laid_off', reach: '801-555-0142' };

test('up: nothing opens without a verified identity, and the backup is not in the way', async () => {
  await turn();
  const person = browser();
  assert.equal((await person.ask('/anything')).status, 302);
  assert.equal(seen.length, 0);
  assert.equal((await person.open('/anything')).text, 'the claim system');
});

test('down: the front page opens to everyone and the claim system is not reached', async () => {
  const { status, text } = await browser().open('/');
  assert.equal(status, 200);
  assert.match(text, /You can still file/);
  assert.equal((await browser().ask('/old/page')).status, 302, 'a page nobody listed stays shut');
  assert.ok(seen.every((h) => h[HEADERS.origin] === TOKEN));
});

test('a verified person files, and gets a receipt with the time', async () => {
  const person = browser();
  assert.match((await person.open('/claim')).text, /Filing as <strong>Jordan Rivera/);
  const { status, text } = await person.post('/claim', { ...GOOD, sub: 'someone-else', name: 'Someone Else' });
  assert.equal(status, 200);
  assert.match(text, /Tuesday, December 29, 2026 at 1:00/);
  const { claims } = openAll(kept, reading);
  assert.equal(claims.length, 1);
  assert.equal(claims[0].name, 'Jordan Rivera', 'the name comes from Login.gov, not from the form');
  assert.notEqual(claims[0].sub, 'someone-else');
  assert.equal(claims[0].checked, true);
  assert.equal(claims[0].at, '2026-12-29T20:00:00.000Z');
  assert.ok(text.includes(claims[0].receipt));
});

test('someone who cannot verify still files, and the claim says so', async () => {
  mock.handle = async () => { throw new Error('Login.gov is down too'); };
  const person = browser();
  assert.equal((await person.open('/unverified')).status, 200);
  const { status, text } = await person.post('/unverified', { ...GOOD, name: 'Casey Morgan' });
  assert.equal(status, 200);
  assert.match(text, /not checked yet/);
  const [claim] = openAll(kept, reading).claims;
  assert.equal(claim.checked, false);
  assert.equal(claim.sub, undefined);
});

test('no page has a field for a Social Security number or a bank account, and an extra field is dropped', async () => {
  const person = browser();
  const { text } = await person.open('/unverified');
  assert.deepEqual([...text.matchAll(/name="(\w+)"/g)].map((m) => m[1]).filter((n, i, all) => all.indexOf(n) === i && n !== 'viewport' && n !== 'robots').sort(), ['employer', 'last', 'name', 'reach', 'why']);
  await person.post('/unverified', { ...GOOD, name: 'Casey Morgan', ssn: '000-00-0000', account: '12345' });
  assert.doesNotMatch(JSON.stringify(openAll(kept, reading).claims), /000-00-0000|12345/);
});

test('what the form keeps cannot be read with what the form holds, and a changed record is refused', async () => {
  await browser().post('/unverified', { ...GOOD, name: 'Casey Morgan' });
  assert.doesNotMatch(kept[0], /Casey|Snowbasin|0142/);
  assert.throws(() => openClaim(JSON.parse(kept[0]), { open: writing.stamp, stamp: reading.stamp }));
  for (const change of [{ at: '2026-12-01T00:00:00.000Z' }, { checked: true }, { receipt: 'AAAAA-AAAAA' }]) {
    const { claims, refused } = openAll([JSON.stringify({ ...JSON.parse(kept[0]), ...change })], reading);
    assert.equal(claims.length, 0);
    assert.equal(refused.length, 1);
  }
  const other = makeKeys();
  assert.equal(openAll([JSON.stringify(sealClaim({ name: 'x' }, { at: NOW, checked: true }, { ...writing, stamp: other.writing.stamp }))], reading).refused.length, 1, 'a record another form stamped');
});

test('no receipt unless the claim was kept', async () => {
  fail = true;
  const { status, text } = await browser().post('/unverified', { ...GOOD, name: 'Casey Morgan' });
  assert.equal(status, 503);
  assert.match(text, /Nothing was filed/);
});

test('a form with something missing comes back filled in, safely, and files nothing', async () => {
  const { status, text } = await browser().post('/unverified', { ...GOOD, name: '"><script>alert(1)</script>', last: '2026-02-30', why: 'constructor' });
  assert.equal(status, 422);
  assert.doesNotMatch(text, /<script>/);
  assert.match(text, /Enter a date/);
  assert.match(text, /Choose one/);
  assert.match(text, /value="Snowbasin Resort"/);
  assert.equal(kept.length, 0);
});

test('nobody files through another site, past the size limit, or around the gateway', async () => {
  const fields = { ...GOOD, name: 'Casey Morgan' };
  assert.equal((await browser().post('/unverified', fields, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await browser().post('/unverified', { ...fields, employer: 'x'.repeat(9000) })).status, 413);
  assert.equal((await fetch(at.backup)).status, 403);
  assert.equal((await fetch(at.backup, { headers: { [HEADERS.origin]: 'the-claim-system-token' } })).status, 403);
  assert.equal((await fetch(`${at.backup}/claim`, { headers: { [HEADERS.origin]: TOKEN, [HEADERS.assertion]: 'made.up.word' } })).status, 403);
  assert.equal(kept.length, 0);
});

test('a flood of claims with no ID runs out of room, and someone who verifies still gets in', async () => {
  const fields = { ...GOOD, name: 'Casey Morgan' };
  clock += 120_000;
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push((await browser().post('/unverified', fields)).status);
  assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
  const person = browser();
  await person.open('/claim');
  assert.equal((await person.post('/claim', GOOD)).status, 200);
  clock += 60_000;
  assert.equal((await browser().post('/unverified', fields)).status, 200);
});

test('someone who files twice keeps the first date', async () => {
  const person = browser();
  await person.open('/claim');
  await person.post('/claim', GOOD);
  clock += 600_000;
  await person.post('/claim', GOOD);
  const { claims } = openAll([...kept].reverse(), reading);
  assert.equal(claims[0].after, undefined);
  assert.equal(claims[1].after, claims[0].receipt);
});

test('what the backup is sent does not open the claim system', async () => {
  const person = browser();
  await person.open('/claim');
  const word = seen.at(-1)[HEADERS.assertion];
  const check = (audience) => verifyAssertion(word, { keys: gateway.jwks.keys, issuer: at.gate, audience, now: clock });
  assert.ok(await check(`${at.gate}/standby`));
  assert.equal(await check(at.gate), null);
  assert.ok(seen.every((h) => h[HEADERS.origin] !== 'the-claim-system-token'));
});

test('when the claim system comes back, a sign-in from before does not open it', async () => {
  const person = browser();
  await person.open('/claim');
  clock += 60_000;
  await turn();
  assert.equal((await person.ask('/claim')).status, 200, 'without the setting, an old sign-in still counts');
  await turn({ GATEWAY_SESSIONS_AFTER: new Date(clock).toISOString() });
  assert.equal((await person.ask('/claim')).status, 302);
  assert.equal((await person.open('/claim')).text, 'the claim system');
});

test('the switch refuses a set-up that cannot work', () => {
  for (const [extra, names] of [
    [{ GATEWAY_STANDBY: '1', GATEWAY_STANDBY_ORIGIN: '' }, /GATEWAY_STANDBY_ORIGIN/],
    [{ GATEWAY_STANDBY_ORIGIN: at.claims }, /a server of its own/],
    [{ GATEWAY_STANDBY_ORIGIN: 'http://backup.example' }, /https/],
    [{ GATEWAY_STANDBY_RULES: 'claim=public' }, /needs a path/],
    [{ GATEWAY_SESSIONS_AFTER: 'yesterday' }, /GATEWAY_SESSIONS_AFTER/],
  ]) assert.throws(() => configFrom(env(extra)), (e) => e instanceof ConfigError && names.test(e.message));
  assert.throws(() => backup({ publicOrigin: at.gate, writing }), /token/);
});
