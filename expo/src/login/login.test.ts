import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';

import { testAndroid, testApple } from '../../../attest/fixtures.mjs';
import { chipSigned } from '../../../idp-mock/rails.mjs';
import { stubFaceCheck } from '../../../idp-mock/rekognition.mjs';
import { createApp } from '../../../idp-mock/server.mjs';
import { readSample, readSampleCard } from '../chip';
import { activeChallenge, checkEvidence, evidenceFrom, type Evidence } from '../chip/evidence';
import { SAMPLE_ANCHOR } from '../chip/sample';
import { nodeTransport } from '../../scripts/login-http';
import { attested, type Attestor } from './attested';
import { answerWebauthn, base64, unbase64, type Signer } from './credential';
import { backupCodes, connect, decode, formWith, parsePage, platformAuthenticators, problem, totpSecret, type Page, type Transport } from './server';
import { handoff, liveOf, referenceIn, refusal } from './handoff';
import type { ServerError } from './wire';
import * as steps from './later/steps';

const servers: HttpServer[] = [];
after(() => servers.forEach((s) => s.close()));

async function mock(options: Record<string, unknown> = {}) {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  server.on('request', createApp({ issuer: base, ...options }));
  return base;
}

const asHtml = (transport: Transport): Transport => (request) => {
  const { 'X-Login-App': _app, ...headers } = request.headers ?? {};
  return transport({ ...request, headers });
};

const inbox = async (base: string) => (await (await fetch(`${base}/mock/inbox`)).json()) as { messages: { to: string; text: string; code: string | null }[]; authenticator_codes: { email: string; code: string }[] };
const appCode = async (base: string, email: string) => (await inbox(base)).authenticator_codes.find((c) => c.email === email)!.code;

function softwareSigner(): Signer & { keys: Map<string, KeyObject> } {
  const keys = new Map<string, KeyObject>();
  return {
    keys,
    async create(id) {
      const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      keys.set(id, pair.privateKey);
      const jwk = pair.publicKey.export({ format: 'jwk' });
      return { publicKey: Uint8Array.from(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')])), attestation: { format: 'none' } };
    },
    async sign(id, data) {
      return Uint8Array.from(sign('sha256', Buffer.from(data), keys.get(id)!));
    },
  };
}

const JORDAN = { email: 'jordan.rivera@example.com', password: 'correct horse battery staple' };

for (const [mode, wrap] of [['HTML forms', asHtml], ['JSON answers', (t: Transport) => t]] as const) {
  test(`${mode}: signs in with a password and an authentication app, then signs out`, async () => {
    const base = await mock();
    const server = connect(base, wrap(nodeTransport()));
    let page = await server.open('/');
    assert.equal(page.kind, 'sign_in');
    const wrong = await steps.signIn(server, page, JORDAN.email, 'not the password');
    assert.equal(wrong.kind, 'sign_in');
    assert.match(problem(wrong) ?? '', /didn’t match/);
    page = await steps.signIn(server, wrong, JORDAN.email, JORDAN.password);
    assert.equal(page.kind, 'totp');
    const miss = await steps.enterCode(server, page, '000000');
    assert.equal(miss.kind, 'totp');
    assert.ok(problem(miss));
    page = await steps.enterCode(server, miss, await appCode(base, JORDAN.email));
    assert.equal(page.kind, 'account');
    assert.equal((await server.api<{ live: boolean }>('GET', '/api/internal/sessions', page.csrf)).body?.live, true);
    page = await steps.signOut(server, page);
    assert.equal(page.kind, 'sign_in');
    assert.equal((await server.open('/account')).kind, 'sign_in');
  });

  test(`${mode}: switches to a text message and to a backup code`, async () => {
    const base = await mock();
    const server = connect(base, wrap(nodeTransport()));
    let page = await steps.signIn(server, await server.open('/'), JORDAN.email, JORDAN.password);
    page = await server.open('/login/two_factor/options');
    assert.equal(page.kind, 'options');
    page = await steps.chooseMethod(server, page, 'sms');
    assert.equal(page.kind, 'sms');
    page = await steps.chooseMethod(server, await server.open('/login/two_factor/options'), 'backup_code');
    assert.equal(page.kind, 'backup_code');
    page = await steps.enterBackupCode(server, page, 'maple-dune-4821');
    assert.equal(page.kind, 'account');
  });

  test(`${mode}: creates an account, adds this phone’s key, and signs in with it`, async () => {
    const base = await mock();
    const server = connect(base, wrap(nodeTransport()));
    const signer = softwareSigner();
    const id = Uint8Array.from(Buffer.from('a key made for this test'));
    const email = 'riley.okafor@example.com';

    let page = await steps.startAccount(server, await server.open('/sign_up/enter_email'), email);
    assert.equal(page.kind, 'verify_email');
    const code = (await inbox(base)).messages.find((m) => m.to === email)!.code!;
    page = await steps.confirmEmail(server, `${base}/sign_up/email/confirm?confirmation_token=${code}&_request_id=`);
    assert.equal(page.kind, 'enter_password');
    const weak = await steps.createPassword(server, page, 'short');
    assert.equal(weak.kind, 'enter_password');
    assert.ok(problem(weak));
    page = await steps.createPassword(server, weak, 'a long invented passphrase 91');
    assert.equal(page.kind, 'methods_setup');
    page = await steps.chooseSetup(server, page, 'webauthn_platform');
    assert.equal(page.kind, 'webauthn_setup');
    page = await steps.addDeviceKey(server, page, signer, id);
    assert.equal(page.kind, 'account');

    const methods = await server.open('/account/two_factor_authentication');
    const keys = platformAuthenticators(methods);
    assert.equal(keys.length, 1);
    assert.equal((await steps.removeKey(server, methods, keys[0])).status, 409);

    page = await steps.signOut(server, methods);
    page = await steps.signIn(server, page, email, 'a long invented passphrase 91');
    assert.equal(page.kind, 'webauthn');
    assert.equal(steps.deviceKeyAsked(page, ['another key']), null);

    const thief = softwareSigner();
    await thief.create(Buffer.from(id).toString('base64url'), new Uint8Array(32));
    const refused = await steps.useDeviceKey(server, page, thief, [base64(id)]);
    assert.equal(refused.kind, 'webauthn');
    assert.ok(problem(refused));

    page = await steps.useDeviceKey(server, refused, signer, [base64(id)]);
    assert.equal(page.kind, 'account');
  });

  test(`${mode}: adds an authentication app and backup codes while creating an account`, async () => {
    const base = await mock();
    const server = connect(base, wrap(nodeTransport()));
    const email = `sam.ortiz.${mode.length}@example.com`;
    let page = await steps.startAccount(server, await server.open('/sign_up/enter_email'), email);
    page = await steps.confirmEmail(server, (await inbox(base)).messages.find((m) => m.to === email)!.code!);
    page = await steps.createPassword(server, page, 'a long invented passphrase 92');
    page = await steps.chooseSetup(server, page, 'auth_app');
    assert.equal(page.kind, 'totp_setup');
    assert.match(totpSecret(page) ?? '', /^[A-Z2-7]{16,}$/);
    page = await steps.confirmApp(server, page, await appCode(base, email), 'Phone');
    assert.equal(page.kind, 'account');

    const other = connect(base, wrap(nodeTransport()));
    const next = `${email}.second`;
    page = await steps.startAccount(other, await other.open('/sign_up/enter_email'), next);
    page = await steps.confirmEmail(other, (await inbox(base)).messages.find((m) => m.to === next)!.code!);
    page = await steps.createPassword(other, page, 'a long invented passphrase 93');
    page = await steps.chooseSetup(other, page, 'backup_code');
    assert.equal(page.kind, 'backup_codes');
    assert.equal(backupCodes(page).length, 10);
    page = await steps.keepBackupCodes(other, page);
    assert.equal(page.kind, 'account');
  });
}

test('a post without the page’s token is sent back to sign in, and another origin gets no cookies', async () => {
  const base = await mock();
  const server = connect(base, nodeTransport());
  const page = await server.open('/');
  const form = formWith(page, 'user[password]')!;
  const forged = { ...form, fields: form.fields.map((f) => (f.name === 'authenticity_token' ? { ...f, value: 'forged' } : f)) };
  const back = await server.send(forged, { 'user[email]': JORDAN.email, 'user[password]': JORDAN.password });
  assert.equal(back.kind, 'sign_in');
  const cross = await fetch(`${base}/`, { headers: { Origin: 'https://login.example-phish.test' } });
  assert.equal(cross.headers.get('access-control-allow-origin'), null);
});

test('a page the app does not know is reported, not guessed at', async () => {
  const base = await mock();
  const server = connect(base, nodeTransport());
  const email = 'pat.lindqvist@example.com';
  let page = await steps.startAccount(server, await server.open('/sign_up/enter_email'), email);
  page = await steps.confirmEmail(server, (await inbox(base)).messages.find((m) => m.to === email)!.code!);
  page = await steps.createPassword(server, page, 'a long invented passphrase 94');
  page = await steps.chooseSetup(server, page, 'phone');
  assert.equal(page.kind, 'other');
  assert.throws(() => steps.enterCode(server, page, "123456"), /page has changed/);
});

function appleAttestor(phone: ReturnType<typeof testApple>): Attestor & { enrolments: number } {
  return {
    platform: 'ios',
    enrolments: 0,
    async enrol(hash) {
      this.enrolments += 1;
      return { keyId: phone.keyId, attestation: Buffer.from(phone.attestHash(Buffer.from(hash))).toString('base64') };
    },
    assert: async (_keyId, clientData) => Buffer.from(phone.assert(Buffer.from(clientData))).toString('base64'),
  };
}

test('account creation is refused without a reCAPTCHA token, and allowed for an attested app', async () => {
  const phone = testApple();
  const base = await mock({ recaptcha: true, attest: { apple: { appId: phone.appId, roots: phone.roots } } });
  const plain = connect(base, nodeTransport());
  const blocked = await steps.startAccount(plain, await plain.open('/sign_up/enter_email'), 'no.token@example.com');
  assert.equal(blocked.kind, 'blocked');

  let kept: string | null = null;
  const attestor = appleAttestor(phone);
  const server = connect(base, attested(nodeTransport(), attestor, base, { get: () => kept, set: (value) => (kept = value) }));
  const email = 'dana.whitfield@example.com';
  let page = await steps.startAccount(server, await server.open('/sign_up/enter_email'), email);
  assert.equal(page.kind, 'verify_email');
  assert.equal(kept, phone.keyId);
  page = await steps.confirmEmail(server, (await inbox(base)).messages.find((m) => m.to === email)!.code!);
  page = await steps.createPassword(server, page, 'a long invented passphrase 95');
  assert.equal(page.kind, 'methods_setup');
  assert.equal(attestor.enrolments, 1);

  const copy = testApple();
  let theirs: string | null = null;
  const fake = connect(base, attested(nodeTransport(), appleAttestor(copy), base, { get: () => theirs, set: (value) => (theirs = value) }));
  const refused = await steps.startAccount(fake, await fake.open('/sign_up/enter_email'), 'copy.app@example.com');
  assert.equal(refused.kind, 'blocked');
});

test('a server that offers no attestation challenge gets no header', async () => {
  const base = await mock();
  let headers = 0;
  const inner = nodeTransport();
  const watch: Transport = (request) => {
    if (request.headers?.['X-Login-App-Attestation']) headers += 1;
    return inner(request);
  };
  const server = connect(base, attested(watch, appleAttestor(testApple()), base, { get: () => null, set: () => {} }));
  const page = await steps.signIn(server, await server.open('/'), JORDAN.email, JORDAN.password);
  assert.equal(page.kind, 'totp');
  assert.equal(headers, 0);
});

test('an Android key registers with its attestation when the server can check it', async () => {
  const maker = testAndroid();
  const base = await mock({ androidAttestation: { packageName: maker.packageName, signingDigests: maker.signingDigests, roots: maker.roots } });
  const made = new Map<string, ReturnType<typeof maker.create>>();
  const signer: Signer = {
    async create(id, challenge) {
      const key = maker.create(Buffer.from(challenge));
      made.set(id, key);
      return { publicKey: Uint8Array.from(key.publicPoint), attestation: { format: 'android-key', certificates: key.certificates.map((c: Buffer) => Uint8Array.from(c)) } };
    },
    sign: async (id, data) => Uint8Array.from(made.get(id)!.sign(Buffer.from(data))),
  };
  const server = connect(base, nodeTransport());
  const email = 'noor.haddad@example.com';
  let page = await steps.startAccount(server, await server.open('/sign_up/enter_email'), email);
  page = await steps.confirmEmail(server, (await inbox(base)).messages.find((m) => m.to === email)!.code!);
  page = await steps.createPassword(server, page, 'a long invented passphrase 96');
  page = await steps.chooseSetup(server, page, 'webauthn_platform');
  page = await steps.addDeviceKey(server, page, signer, Uint8Array.from(Buffer.from('android key')));
  assert.equal(page.kind, 'account');

  const wrong = testAndroid({ packageName: 'example.copy' });
  const copy: Signer = {
    async create(_id, challenge) {
      const key = wrong.create(Buffer.from(challenge));
      made.set('copy', key);
      return { publicKey: Uint8Array.from(key.publicPoint), attestation: { format: 'android-key', certificates: key.certificates.map((c: Buffer) => Uint8Array.from(c)) } };
    },
    sign: async (_id, data) => Uint8Array.from(made.get('copy')!.sign(Buffer.from(data))),
  };
  const again = await server.open('/webauthn_setup?platform=true');
  assert.equal(again.kind, 'webauthn_setup');
  const refused = await steps.addDeviceKey(server, again, copy, Uint8Array.from(Buffer.from('copied app')));
  assert.equal(refused.kind, 'webauthn_setup');
  assert.match(problem(refused) ?? '', /not accepted/);
});

async function website(base: string) {
  const browser = connect(base, nodeTransport());
  let page = await steps.signIn(browser, await browser.open('/'), JORDAN.email, JORDAN.password);
  page = await steps.enterCode(browser, page, await appCode(base, JORDAN.email));
  assert.equal(page.kind, 'account');
  const start = async () => {
    const shown = await browser.open('/verify/hybrid_handoff');
    const uuid = referenceIn(/id="app-link" href="([^"]+)"/.exec(shown.html)?.[1].replace(/&amp;/g, '&') ?? String((shown.data as { link?: string } | undefined)?.link ?? ''));
    assert.ok(uuid);
    return uuid;
  };
  const poll = async () => (await browser.api('GET', '/verify/link_sent/poll', null)).status;
  return { start, poll };
}

const signed = (nonce: string) => readSample({ activeChallenge: activeChallenge(nonce) });

test('the website hands off to the app, the app sends a chip read, and the website carries on', async () => {
  const base = await mock({ app: 'https://app.example/' });
  const site = await website(base);
  const uuid = await site.start();
  assert.equal(await site.poll(), 202);

  const app = handoff(base, nodeTransport());
  const asked = await app.begin(uuid);
  assert.deepEqual({ portrait: asked.portrait, wallets: asked.wallets }, { portrait: false, wallets: { apple: false, openid4vp: null } });
  const read = await readSample();
  const evidence = evidenceFrom(await signed(asked.nonce), asked.nonce);
  assert.deepEqual(Object.keys(evidence.data_groups).sort(), ['1', '14', '15']);
  assert.deepEqual(Object.keys(evidenceFrom(await signed(asked.nonce), asked.nonce, true).data_groups).sort(), ['1', '14', '15', '2']);

  const verdict = checkEvidence(evidence, [SAMPLE_ANCHOR]);
  assert.deepEqual(verdict.reasons, []);
  assert.equal(verdict.claims?.family_name, read.mrz.surname);
  assert.match(checkEvidence(evidence, []).reasons.join(' '), /No trusted country certificate/);
  assert.equal(checkEvidence({ ...evidence, device: { access: 'PACE', clone_checks: [{ method: 'Active Authentication', ok: false }] } }, [SAMPLE_ANCHOR]).ok, false);

  const changed = unbase64(evidence.data_groups['1']);
  changed[changed.length - 20] ^= 1;
  const tampered: Evidence = { ...evidence, data_groups: { ...evidence.data_groups, '1': base64(changed) } };
  assert.equal(checkEvidence(tampered, [SAMPLE_ANCHOR]).ok, false);
  const refused = await app.submit(uuid, tampered);
  assert.deepEqual(refused, { verified: false, code: 'data_group_hash', error: 'What the chip sent does not match its own signature.' });
  assert.equal(await site.poll(), 202);

  const replay = await app.submit(uuid, evidence);
  assert.equal(replay.verified === false && replay.code, 'nonce');

  const fresh = await app.begin(uuid);
  const copy = await app.submit(uuid, { ...evidenceFrom(await signed(fresh.nonce), fresh.nonce), device: { access: 'PACE', clone_checks: [] } });
  assert.equal(copy.verified === false && copy.code, 'clone_check');

  assert.equal(evidence.active_authentication?.signature.length, 88);
  assert.equal(evidenceFrom(read, asked.nonce).active_authentication, undefined);
  assert.deepEqual(checkEvidence(evidenceFrom(read, asked.nonce), [SAMPLE_ANCHOR], new Date(), { requireBound: true }).reasons, ['The chip’s signature over this request was not sent']);
  assert.deepEqual(checkEvidence({ ...evidence, nonce: 'another' }, [SAMPLE_ANCHOR]).reasons, ['The chip’s signature over this request does not hold']);

  const unbound = await app.begin(uuid);
  const loose = await app.submit(uuid, evidenceFrom(read, unbound.nonce));
  assert.deepEqual(loose, { verified: false, code: 'active_authentication', error: 'The chip’s own signature did not hold. Try the read again.' });
  const moved = await app.begin(uuid);
  const borrowed = await app.submit(uuid, { ...evidenceFrom(read, moved.nonce), active_authentication: evidence.active_authentication });
  assert.equal(borrowed.verified === false && borrowed.code, 'active_authentication');

  const last = await app.begin(uuid);
  assert.deepEqual(await app.submit(uuid, evidenceFrom(await signed(last.nonce), last.nonce)), { verified: true, next: null });
  assert.equal(await site.poll(), 200);
  await assert.rejects(app.begin(uuid), /already used/);
  const again = await app.chip(uuid);
  const twice = await app.submit(uuid, evidenceFrom(await signed(again!.nonce), again!.nonce));
  assert.equal(twice.verified === false && twice.code, 'nonce');
});

test('the server side can check the chip’s own signature over the nonce, for an EC key and an RSA key', async () => {
  for (const read of [readSample, readSampleCard]) {
    const bound = await read({ activeChallenge: activeChallenge('nonce-one') });
    const signature = base64(bound.raw.activeSignature!);
    const dg15 = Buffer.from(bound.raw.files[15]);
    assert.equal(bound.clone.checks.find((c) => c.method === 'Active Authentication')?.ok, true);
    assert.equal(chipSigned(dg15, signature, 'nonce-one'), true);
    assert.equal(chipSigned(dg15, signature, 'nonce-two'), false);
    assert.equal(chipSigned(dg15, undefined, 'nonce-one'), false);
    assert.equal((await read()).raw.activeSignature, undefined);
  }
});

test('a link that is unknown or malformed gets nowhere, and a nonce belongs to the client that asked for it', async () => {
  const base = await mock();
  const app = handoff(base, nodeTransport());
  await assert.rejects(app.begin('3f2b8c1e-6a4d-4e0b-9c57-1d2e3f4a5b6c'), /expired/);
  assert.equal(referenceIn('https://idp.example/verify/passport_chip?document-capture-session=../../account'), null);
  assert.equal(referenceIn('https://idp.example/verify/passport_chip?document-capture-session=3F2B8C1E-6A4D-4E0B-9C57-1D2E3F4A5B6C&request_id=x'), '3f2b8c1e-6a4d-4e0b-9c57-1d2e3f4a5b6c');

  const site = await website(base);
  const uuid = await site.start();
  const { nonce } = await app.begin(uuid);
  const thief = handoff(base, nodeTransport());
  await assert.rejects(thief.submit(uuid, evidenceFrom(await signed(nonce), nonce)), /opened on another phone/);
  await assert.rejects(thief.begin(uuid), /opened on another phone/);
  assert.equal(await site.poll(), 202);
  assert.deepEqual(await app.submit(uuid, evidenceFrom(await signed(nonce), nonce)), { verified: true, next: null });
});

test('when the server checks attestation, the chip nonce is the challenge and an unattested read is refused', async () => {
  const phone = testApple();
  const base = await mock({ attest: { apple: { appId: phone.appId, roots: phone.roots } } });
  const site = await website(base);
  const uuid = await site.start();

  const inner = nodeTransport();
  const plain = handoff(base, inner);
  const plainNonce = (await plain.begin(uuid)).nonce;
  const refused = await plain.submit(uuid, evidenceFrom(await signed(plainNonce), plainNonce));
  assert.deepEqual(refused, { verified: false, code: 'attestation', error: 'The server could not check that this is the real app on a real phone.' });

  let kept: string | null = null;
  let challenges = 0;
  const counted: Transport = (request) => {
    if (request.url.includes('/app_attestation/challenge')) challenges += 1;
    return inner(request);
  };
  const genuine = handoff(base, attested(counted, appleAttestor(phone), base, { get: () => kept, set: (value) => (kept = value) }));
  const genuineNonce = (await genuine.begin(uuid)).nonce;
  assert.deepEqual(await genuine.submit(uuid, evidenceFrom(await signed(genuineNonce), genuineNonce)), { verified: true, next: null });
  assert.equal(challenges, 0);
  assert.equal(await site.poll(), 200);
});

test('a wallet ID is asked for and sent at its own address, bound to its own nonce, and the chip address knows nothing of it', async () => {
  const closed = await mock();
  const shut = await website(closed);
  const first = await shut.start();
  const plain = handoff(closed, nodeTransport());
  const asked = await plain.begin(first);
  assert.deepEqual([asked.chip, asked.wallets], [true, { apple: false, openid4vp: null }]);
  assert.match(asked.hint ?? '', /^.\*\*\*@example\.com$/);
  assert.equal(await plain.wallet(first), null);
  assert.equal(refusal('digital_id_no_trusted_issuer'), refusal('digital_id_mismatch'));

  const open = await mock({ digitalId: true });
  const site = await website(open);
  const uuid = await site.start();
  const app = handoff(open, nodeTransport());
  const offered = await app.begin(uuid);
  assert.equal(offered.wallets.apple, true);
  const stale = await app.wallet(uuid);
  const fresh = await app.wallet(uuid);
  assert.ok(stale && fresh);
  assert.equal(JSON.parse(fresh.wallets.openid4vp!).requests[0].data.nonce, fresh.nonce);
  const old = await app.present(uuid, stale.nonce, { format: 'harness', response: `apple:${stale.nonce}` });
  assert.equal(old.verified === false && old.code, 'nonce');
  const next = await app.wallet(uuid);
  const borrowed = await app.present(uuid, next!.nonce, { format: 'harness', response: `apple:${fresh.nonce}` });
  assert.equal(borrowed.verified === false && borrowed.code, 'digital_id_unsupported');
  const crossed = await app.chip(uuid);
  const wrong = await app.present(uuid, crossed!.nonce, { format: 'harness', response: `apple:${crossed!.nonce}` });
  assert.equal(wrong.verified === false && wrong.code, 'nonce');
  const shaped = await app.wallet(uuid);
  const bad = await app.present(uuid, shaped!.nonce, 'AAAA' as never);
  assert.equal(bad.verified === false && bad.code, 'digital_id_format');
  const last = await app.wallet(uuid);
  assert.deepEqual(await app.present(uuid, last!.nonce, { format: 'harness', response: `google:${last!.nonce}` }), { verified: true, next: null });
  assert.equal(await site.poll(), 200);
});

test('after the chip, a face picture and the prompts it followed go to the server, which decides', async () => {
  const base = await mock({ selfie: true });
  const site = await website(base);
  const uuid = await site.start();
  const app = handoff(base, nodeTransport());
  const asked = await app.begin(uuid);
  assert.equal(asked.portrait, true);
  const liveness = { provider: 'head-turn-v1', transcript: { steps: [{}, {}] } };
  const send = async (said: string) => {
    const check = await app.face(uuid);
    assert.equal(check?.vendor, null);
    return app.selfie(uuid, { nonce: check!.nonce, image: btoa(`acted-face:${said}`), liveness });
  };
  await assert.rejects(app.face(uuid), /could not take/);
  const again = await app.chip(uuid);
  assert.deepEqual(await app.submit(uuid, evidenceFrom(await signed(again!.nonce), again!.nonce, true)), { verified: true, next: 'selfie' });

  const codes: unknown[] = [];
  for (const said of ['no_match', 'not_live']) {
    const answer = await send(said);
    codes.push(answer.verified === false && answer.code);
  }
  assert.deepEqual(codes, ['selfie_no_match', 'selfie_not_live']);
  const stale = await app.selfie(uuid, { nonce: again!.nonce, image: btoa('acted-face:match'), liveness });
  assert.equal(stale.verified === false && stale.code, 'nonce');
  assert.deepEqual(await send('match'), { verified: true, next: null });
  await assert.rejects(app.face(uuid), /could not take/);
});

test('a fourth try at the face is turned away, a match with no liveness judgment does not pass, and a vendor capture is named', async () => {
  const base = await mock({ selfie: true });
  const site = await website(base);
  const uuid = await site.start();
  const app = handoff(base, nodeTransport());
  const first = await app.chip(uuid);
  await app.submit(uuid, evidenceFrom(await signed(first!.nonce), first!.nonce, true));
  const send = async (target: typeof app, id: string, said: string) => {
    const check = await target.face(id);
    return target.selfie(id, { nonce: check!.nonce, image: btoa(`acted-face:${said}`), liveness: { provider: 'head-turn-v1', transcript: {} } });
  };
  for (const said of ['poor_quality', 'unavailable', 'no_match']) assert.equal((await send(app, uuid, said)).verified, false);
  await assert.rejects(send(app, uuid, 'match'), /Too many tries/);

  const unjudged = await mock({ selfie: true, livenessJudged: false });
  const other = await website(unjudged);
  const second = await other.start();
  const phone = handoff(unjudged, nodeTransport());
  const nonce = (await phone.chip(second))!.nonce;
  await phone.submit(second, evidenceFrom(await signed(nonce), nonce, true));
  const answer = await send(phone, second, 'match');
  assert.equal(answer.verified === false && answer.code, 'selfie_liveness_unavailable');

  const vendor = await mock({ selfie: true, selfieVendor: 'aws_face_liveness' });
  const third = await (await website(vendor)).start();
  const held = handoff(vendor, nodeTransport());
  const read = (await held.chip(third))!.nonce;
  await held.submit(third, evidenceFrom(await signed(read), read, true));
  assert.equal((await held.face(third))?.vendor, 'aws_face_liveness');
});

test('with a live check on the server, the app gets a session and narrow credentials, sends no picture, and the server decides', async () => {
  const base = await mock({ selfie: true, faceCheck: stubFaceCheck() });
  const site = await website(base);
  const uuid = await site.start();
  const app = handoff(base, nodeTransport());
  const first = await app.chip(uuid);
  assert.deepEqual(await app.submit(uuid, evidenceFrom(await signed(first!.nonce), first!.nonce, true)), { verified: true, next: 'selfie' });
  const answer = async (acted: string, session?: string) => {
    const check = await app.face(uuid);
    assert.equal(check!.vendor, 'aws_face_liveness');
    assert.deepEqual(Object.keys(check!.live!.credentials).sort(), ['accessKeyId', 'expiresAt', 'secretAccessKey', 'sessionToken']);
    return app.selfie(uuid, { nonce: check!.nonce, liveness: { provider: 'aws_face_liveness', session_id: session ?? check!.live!.sessionId, acted } });
  };
  const wrong = await answer('match', '11111111-2222-4333-8444-555555555555');
  assert.equal(wrong.verified === false && wrong.code, 'selfie_malformed');
  const live = await answer('not_live');
  assert.equal(live.verified === false && live.code, 'selfie_not_live');
  const check = await app.face(uuid);
  const pictured = await app.selfie(uuid, { nonce: check!.nonce, image: btoa('acted-face:match'), liveness: { provider: 'head-turn-v1', transcript: {} } });
  assert.equal(pictured.verified === false && pictured.code, 'selfie_malformed');
  await assert.rejects(answer('match'), /Too many tries/);

  for (const [acted, code] of [['no_match', 'selfie_no_match'], ['poor_quality', 'selfie_quality'], ['unavailable', 'selfie_unavailable'], ['expired', 'selfie_liveness_unavailable']] as const) {
    const other = await mock({ selfie: true, faceCheck: stubFaceCheck() });
    const again = await (await website(other)).start();
    const phone = handoff(other, nodeTransport());
    const nonce = (await phone.chip(again))!.nonce;
    await phone.submit(again, evidenceFrom(await signed(nonce), nonce, true));
    const offered = await phone.face(again);
    const refused = await phone.selfie(again, { nonce: offered!.nonce, liveness: { provider: 'aws_face_liveness', session_id: offered!.live!.sessionId, acted } });
    assert.equal(refused.verified === false && refused.code, code);
    const second = await phone.face(again);
    assert.deepEqual(await phone.selfie(again, { nonce: second!.nonce, liveness: { provider: 'aws_face_liveness', session_id: second!.live!.sessionId, acted: 'match' } }), { verified: true, next: null });
  }
});

test('a capture the app cannot use whole is not used at all', () => {
  const good = { kind: 'aws_face_liveness', session_id: '0b0d5e3a-3c1f-4a54-9d0e-5f2b7a1c9e10', region: 'us-east-1', credentials: { access_key_id: 'a', secret_access_key: 'b', session_token: 'c', expires_at: '2030-01-01T00:15:00Z' } };
  assert.equal(liveOf(good)?.sessionId, good.session_id);
  assert.equal(liveOf({ ...good, kind: 'azure_face_liveness' }), null);
  assert.equal(liveOf({ ...good, region: 'https://evil.example' }), null);
  assert.equal(liveOf({ ...good, session_id: 'x' }), null);
  assert.equal(liveOf({ ...good, credentials: { ...good.credentials, session_token: undefined } }), null);
  assert.equal(liveOf(undefined), null);
});

test('a passkey answers the challenge it was offered, once, and is only held for the browser to confirm', async () => {
  const none = await mock();
  const off = handoff(none, nodeTransport());
  assert.equal(await off.offer(await (await website(none)).start()), null);

  const base = await mock({ passkey: true });
  const uuid = await (await website(base)).start();
  const app = handoff(base, nodeTransport());
  const offer = await app.offer(uuid);
  assert.ok(offer);
  assert.equal(offer.rp, 'secure.login.gov');
  assert.match(offer.name, /^j\*\*\*@example\.com$/);
  const url64 = (text: string) => Buffer.from(text).toString('base64url');
  const made = (challenge: string) => ({ id: url64('credential'), clientDataJSON: url64(JSON.stringify({ type: 'webauthn.create', challenge, origin: 'harness' })), attestationObject: url64('harness') });
  assert.equal(await app.passkey(uuid, offer, made('someone-elses-challenge'), 'Test'), false);
  assert.equal(await app.passkey(uuid, offer, made(offer.challenge), 'Test'), false);
  const fresh = await app.offer(uuid);
  assert.ok(fresh);
  assert.notEqual(fresh.challenge, offer.challenge);
  assert.equal(await app.passkey(uuid, fresh, made(fresh.challenge), 'Test'), true);
  assert.equal(await app.passkey(uuid, fresh, made(fresh.challenge), 'Test'), false);
});

test('the real sign-in page’s markup is read: the form, its token and the error', () => {
  const html = `<html><head><title>Sign in | Login.gov</title><meta name="csrf-param" content="authenticity_token" /><meta name="csrf-token" content="meta&amp;token" /></head><body>
    <div role="alert" class="usa-alert usa-alert--error margin-bottom-4"> <div class="usa-alert__body"> <p class="usa-alert__text">The email or password you’ve entered is wrong. Try <a href="/users/password/new">resetting your password</a>.</p> </div> </div>
    <h1 class="page-heading">Sign in for existing users</h1>
    <form class="simple_form margin-top-4 new_user" id="new_user" autocomplete="off" action="/" accept-charset="UTF-8" method="post"><input type="hidden" name="authenticity_token" value="form-token" autocomplete="off" />
    <input class="usa-input" required="required" type="email" name="user[email]" id="user_email" /><input autocomplete="current-password" type="password" name="user[password]" />
    <input type="hidden" name="platform_authenticator_available" id="platform_authenticator_available" autocomplete="off" /><button name="button" type="submit">Submit</button></form>
    <form class="button_to" method="post" action="/logout"><input type="hidden" name="_method" value="delete" autocomplete="off" /><button type="submit">x</button><input type="hidden" name="authenticity_token" value="other" /></form></body></html>`;
  const page: Page = parsePage('https://idp.example.test/', html);
  assert.equal(page.kind, 'sign_in');
  assert.equal(page.csrf, 'meta&token');
  assert.equal(page.heading, 'Sign in for existing users');
  assert.equal(problem(page), 'The email or password you’ve entered is wrong. Try resetting your password .');
  const form = formWith(page, 'user[password]')!;
  assert.equal(form.action, '/');
  assert.equal(form.fields.find((f) => f.name === 'authenticity_token')?.value, 'form-token');
  assert.equal(page.forms[1].method, 'delete');
  assert.equal(decode('&#39;&quot;&#x27;&amp;'), `'"'&`);
});

test('the server can switch the app off or ask for a newer one, and the app says which', async () => {
  const off = await mock({ appGate: { available: false } });
  const uuid = await (await website(off)).start();
  await assert.rejects(handoff(off, nodeTransport(), { version: '1.0.0' }).begin(uuid), (error: { code?: string }) => error.code === 'unavailable');

  const newer = await mock({ appGate: { minimumVersion: '1.2.0', storeUrl: 'https://apps.apple.com/us/app/example/id0' } });
  const next = await (await website(newer)).start();
  await assert.rejects(handoff(newer, nodeTransport(), { version: '1.1.9' }).begin(next), (error: { code?: string; link?: string }) => error.code === 'update' && error.link === 'https://apps.apple.com/us/app/example/id0');
  await assert.rejects(handoff(newer, nodeTransport()).begin(next), (error: { code?: string }) => error.code === 'update');
  const current = handoff(newer, nodeTransport(), { version: '1.2.0' });
  assert.equal((await current.begin(next)).chip, true);
});

test('a chip that offers no copy check is refused unless the server’s policy takes it, and one that offers a check must pass it', async () => {
  const bare = (evidence: Evidence): Evidence => ({ ...evidence, data_groups: { '1': evidence.data_groups['1'] }, active_authentication: undefined, device: { access: 'BAC', clone_checks: [] } });
  const strict = await mock();
  const first = await (await website(strict)).start();
  const app = handoff(strict, nodeTransport());
  const asked = await app.begin(first);
  const refused = await app.submit(first, bare(evidenceFrom(await signed(asked.nonce), asked.nonce)));
  assert.equal(refused.verified === false && refused.code, 'copy_check_unavailable');
  assert.match(refused.verified === false ? refused.error : '', /no check that it is not a copy.*another way on the website/);

  const lenient = await mock({ withoutCopyCheck: true });
  const second = await (await website(lenient)).start();
  const other = handoff(lenient, nodeTransport());
  const skipped = await other.begin(second);
  const full = evidenceFrom(await signed(skipped.nonce), skipped.nonce);
  const hidden = await other.submit(second, { ...full, device: { access: 'PACE', clone_checks: [] } });
  assert.equal(hidden.verified === false && hidden.code, 'clone_check');
  const again = await other.chip(second);
  assert.deepEqual(await other.submit(second, bare(evidenceFrom(await signed(again!.nonce), again!.nonce))), { verified: true, next: null });
});

test('the server judges Active Authentication itself, and takes the other two copy checks on the app’s word', async () => {
  const strict = await mock();
  const uuid = await (await website(strict)).start();
  const app = handoff(strict, nodeTransport());
  await app.begin(uuid);
  const fresh = async () => {
    const asked = await app.chip(uuid);
    return evidenceFrom(await signed(asked!.nonce), asked!.nonce);
  };
  const vouched = (evidence: Evidence) => evidence.device.clone_checks.filter((c) => c.method !== 'Active Authentication');
  const failed = await fresh();
  assert.ok(vouched(failed).length > 0);
  const refused = await app.submit(uuid, { ...failed, device: { access: 'PACE', clone_checks: vouched(failed).map((c) => ({ ...c, ok: false })) } });
  assert.equal(refused.verified === false && refused.code, 'clone_check');
  const unnamed = await fresh();
  const other = await app.submit(uuid, { ...unnamed, device: { access: 'PACE', clone_checks: [{ method: 'Some other check', ok: true }] } });
  assert.equal(other.verified === false && other.code, 'clone_check');
  const mapped = await fresh();
  const bare = await app.submit(uuid, { ...mapped, data_groups: { '1': mapped.data_groups['1'] }, active_authentication: undefined, device: { access: 'PACE', clone_checks: [{ method: 'Chip Authentication mapping', ok: true }] } });
  assert.deepEqual(bare, { verified: true, next: null });
});

test('an Active Authentication entry the phone could not check does not refuse a read whose signature holds', async () => {
  const strict = await mock();
  const uuid = await (await website(strict)).start();
  const app = handoff(strict, nodeTransport());
  const asked = await app.begin(uuid);
  const evidence = evidenceFrom(await signed(asked.nonce), asked.nonce);
  const checks = [...evidence.device.clone_checks.filter((c) => c.method !== 'Active Authentication'), { method: 'Active Authentication', ok: false }];
  assert.deepEqual(await app.submit(uuid, { ...evidence, device: { access: 'PACE', clone_checks: checks } }), { verified: true, next: null });
});

test('opened cold, a wallet ID makes an account with no email, a Social Security number and a phone verify it, and a passkey signs in next time', async () => {
  const { connect: rendered } = await import('./pages');
  const base = await mock({ digitalId: true, passkey: true });
  const transport = nodeTransport();
  const app = handoff(base, transport);
  const pages = rendered(base, transport);
  const url64 = (text: string) => Buffer.from(text).toString('base64url');

  // No passkey on any account yet: the sheet offers one nobody has, and the server says no.
  const asked = await app.passkeyAsk();
  assert.ok(asked);
  assert.equal(asked.rp, 'secure.login.gov');
  const stranger = { id: url64('nobody'), clientDataJSON: url64(JSON.stringify({ type: 'webauthn.get', challenge: asked.challenge, origin: 'harness' })), authenticatorData: url64('harness'), signature: url64('harness') };
  assert.equal((await app.passkeySignIn(asked, stranger)).signedIn, false);

  const uuid = await app.start({ consent: true });
  assert.ok(uuid);
  const begun = await app.begin(uuid);
  assert.equal(begun.hint, null, 'a cold session names no account');
  const shown = await app.wallet(uuid);
  assert.ok(shown?.wallets.apple);
  const outcome = await app.present(uuid, shown.nonce, { format: 'harness', response: `apple:${shown.nonce}` });
  assert.deepEqual(outcome, { verified: true, next: 'ssn', account: 'new' });

  assert.deepEqual(await app.ssn(uuid, '123'), { result: 'failed', error: 'That is not a Social Security number. Check it and try again.' });
  assert.equal((await app.ssn(uuid, '123-45-9999')).result, 'failed');
  const matched = await app.ssn(uuid, '123-45-6789');
  assert.deepEqual(matched, { result: 'needs_phone', next: '/webauthn_setup?platform=true' }, 'the passkey first: the phone page needs a second factor');

  let page = await pages.open(matched.next);
  assert.equal(page.screen, 'webauthn_setup');
  assert.equal(page.email, null, 'the account has no email');
  assert.ok(page.webauthn?.user?.name, 'the passkey is named for the person, with no email to name it by');
  const registered = await answerWebauthn(softwareSigner(), page.webauthn!, base, async () => false, () => new Uint8Array(randomBytes(32)));
  const over = Object.fromEntries(Object.entries(page.webauthn!.fields).filter(([key]) => key in registered).map(([key, name]) => [name, registered[key]]));
  page = await pages.send(page.forms[page.webauthn!.form ?? 0], { values: {}, checks: {} }, undefined, over);
  assert.equal(page.path, '/rules_of_use');
  page = await pages.send(page.forms[0], { values: {}, checks: {} });
  assert.equal(page.path, '/rules_of_use', 'the rules must be accepted');
  assert.equal(page.alert, 'Please check this box to continue');
  page = await pages.send(page.forms[0], { values: {}, checks: { 'rules_of_use_form[terms_accepted]=1': true } });
  assert.equal(page.screen, 'idv_phone');
  page = await pages.send(page.forms[0], { values: { 'idv_phone_form[phone]': '(202) 555-0100', 'idv_phone_form[otp_delivery_preference]': 'sms' }, checks: {} });
  assert.equal(page.screen, 'idv_phone_confirmation');
  const code = (await inbox(base)).messages[0].code!;
  page = await pages.send(page.forms[0], { values: { code }, checks: {} });
  assert.equal(page.path, '/manage/password', 'the last step needs a password, and this account has none');
  page = await pages.send(page.forms[0], { values: { 'update_user_password_form[password]': 'short', 'update_user_password_form[password_confirmation]': 'short' }, checks: {} });
  assert.match(page.errors.join(' '), /12 characters/);
  const phrase = 'an invented passphrase 27';
  page = await pages.send(page.forms[0], { values: { 'update_user_password_form[password]': phrase, 'update_user_password_form[password_confirmation]': phrase }, checks: {} });
  assert.deepEqual([page.screen, page.webauthn], ['idv_enter_password', null]);
  page = await pages.send(page.forms[0], { values: { 'user[password]': phrase }, checks: {} });
  assert.equal(page.screen, 'idv_personal_key');
  page = await pages.send(page.forms[0], { values: {}, checks: { 'acknowledgment=1': true } });
  assert.equal(page.screen, 'account');
  assert.equal(page.verified, true);
  assert.match(page.body.map((b) => b.text).join(' '), /ANA LIMA/);

  // The passkey from the hand-off step: with no browser to confirm it, it is added to the account at once.
  const offer = await app.offer(uuid);
  assert.ok(offer);
  const made = { id: url64('cold-passkey'), clientDataJSON: url64(JSON.stringify({ type: 'webauthn.create', challenge: offer.challenge, origin: 'harness' })), attestationObject: url64('harness') };
  assert.equal(await app.passkey(uuid, offer, made, 'Test'), true);

  // Next time: a fresh phone signs in with the passkey alone.
  const fresh = handoff(base, nodeTransport());
  const again = await fresh.passkeyAsk();
  assert.ok(again);
  const used = { id: made.id, clientDataJSON: url64(JSON.stringify({ type: 'webauthn.get', challenge: again.challenge, origin: 'harness' })), authenticatorData: url64('harness'), signature: url64('harness') };
  assert.deepEqual(await fresh.passkeySignIn(again, used), { signedIn: true, next: '/account' });
  assert.equal((await fresh.passkeySignIn(again, used)).signedIn, false, 'a challenge is used once');

  // The same digital ID again makes another account: a name and a date of birth do not say whose account it is.
  const second = handoff(base, nodeTransport());
  const id = (await second.start({ consent: true }))!;
  await second.begin(id);
  const nonce = (await second.wallet(id))!.nonce;
  assert.deepEqual(await second.present(id, nonce, { format: 'harness', response: `google:${nonce}` }), { verified: true, next: 'ssn', account: 'new' });
});

test('the last step asks the passkey instead of a password, and the same passkey opens what was verified later', async () => {
  const base = await mock({ digitalId: true, passkeyUnlock: true, fixtures: true });
  const transport = nodeTransport();
  const app = handoff(base, transport);
  const pages = (await import('./pages')).connect(base, transport);
  const phone = softwareSigner();
  const held = new Set<string>();
  const secret = randomBytes(32);
  // What a phone's passkey does with the salt: the same salt gives the same 32 bytes, and another passkey gives others.
  const answer = async (page: import('./pages').Page, { salted = true, key = secret } = {}) => {
    const ask = page.webauthn!;
    const made = await answerWebauthn(phone, ask, base, async (id) => held.has(id), () => new Uint8Array(randomBytes(32)));
    if (ask.kind === 'create') held.add(Buffer.from(made.credential_id, 'base64').toString('base64url'));
    if (salted) made.prf_output = createHmac('sha256', key).update(Buffer.from(ask.prf_salt!, 'base64url')).digest('base64');
    const over = Object.fromEntries(Object.entries(ask.fields).filter(([name]) => name in made).map(([name, field]) => [field, made[name]]));
    return pages.send(page.forms[ask.form ?? 0], { values: {}, checks: {} }, undefined, over);
  };

  const uuid = (await app.start({ consent: true }))!;
  await app.begin(uuid);
  const { nonce } = (await app.wallet(uuid))!;
  await app.present(uuid, nonce, { format: 'harness', response: `apple:${nonce}` });
  const matched = await app.ssn(uuid, '123-45-6789');
  let page = await pages.open(matched.result === 'failed' ? '/' : matched.next);
  assert.equal(page.webauthn?.prf_salt?.length, 43);
  page = await answer(page);
  page = await pages.send(page.forms[0], { values: {}, checks: { 'rules_of_use_form[terms_accepted]=1': true } });
  page = await pages.send(page.forms[0], { values: { 'idv_phone_form[phone]': '(202) 555-0100', 'idv_phone_form[otp_delivery_preference]': 'sms' }, checks: {} });
  page = await pages.send(page.forms[0], { values: { code: (await inbox(base)).messages[0].code! }, checks: {} });

  assert.deepEqual([page.screen, page.webauthn?.kind, page.webauthn?.user_verification, page.step?.label], ['idv_enter_password', 'get', 'required', 'Secure your account']);
  assert.ok(!page.forms.some((form) => form.fields.some((field) => field.type === 'password')), 'no password is asked for');
  assert.ok(page.links.some((link) => link.text === 'Create a password instead'));
  page = await answer(page, { salted: false });
  assert.match(page.alert ?? '', /couldn’t protect your information/, 'a passkey that makes no secret is told so');
  page = await answer(page);
  assert.equal(page.screen, 'idv_personal_key');
  page = await pages.send(page.forms[0], { values: {}, checks: { 'acknowledgment=1': true } });
  assert.equal(page.verified, true);

  await pages.send((await pages.open('/add/email')).forms[0], { values: { 'user[email]': 'ana.lima@example.com' }, checks: {} });
  const link = new URL((await inbox(base)).messages[0].text.match(/https?:\S+/)![0]);
  await fetch(`${base}${link.pathname}${link.search}`);

  const signIn = async (salted: boolean) => {
    const fresh = nodeTransport();
    const back = handoff(base, fresh);
    const ask = (await back.passkeyAsk())!;
    assert.equal(ask.salt?.length, 43);
    const made = await answerWebauthn(phone, { kind: 'get', challenge: ask.challenge, allow: [...held] }, base, async (id) => held.has(id), () => new Uint8Array(32));
    const prf = createHmac('sha256', secret).update(Buffer.from(ask.salt!, 'base64url')).digest('base64url');
    const used = { id: made.credential_id, clientDataJSON: made.client_data_json, authenticatorData: made.authenticator_data, signature: made.signature, ...(salted ? { prf } : {}) };
    assert.equal((await back.passkeySignIn(ask, used)).signedIn, true, 'signing in works either way');
    return (await import('./pages')).connect(base, fresh);
  };
  assert.equal((await (await signIn(true)).open('/mock/agency')).path, '/account', 'the sign-in opened it');

  const later = await signIn(false);
  page = await later.open('/mock/agency');
  assert.equal(page.path, '/login/password');
  const { asksPassword, closed } = await import('./doors');
  assert.ok(!closed(page.path, 'production') && !asksPassword(page, 'production'), 'the store build draws it');
});

test('opened cold, a passport chip needs a face matched with the chip photo before the Social Security number; a wallet ID never does', async () => {
  const base = await mock({ digitalId: true });
  const app = handoff(base, nodeTransport());
  const uuid = (await app.start({ consent: true }))!;
  await app.begin(uuid);
  const asked = (await app.chip(uuid))!;
  assert.equal(asked.portrait, true, 'the server asks for the chip photo so it can compare a face with it');
  const read = await app.submit(uuid, evidenceFrom(await signed(asked.nonce), asked.nonce, true));
  assert.deepEqual(read, { verified: true, next: 'selfie', account: 'new' });

  await assert.rejects(app.ssn(uuid, '123-45-6789'), (error: ServerError) => error.code === 'claimed', 'no number before the face');

  const first = await app.evidenceFace(uuid);
  assert.ok(first);
  assert.equal(first.vendor, null);
  const refused = await app.evidenceSelfie(uuid, { nonce: first.nonce, image: btoa('acted-face:no_match'), liveness: { provider: 'head-turn-v1', transcript: {} } });
  assert.equal(refused.verified === false && refused.code, 'selfie_no_match');
  const stale = await app.evidenceSelfie(uuid, { nonce: first.nonce, image: btoa('acted-face:match'), liveness: { provider: 'head-turn-v1', transcript: {} } });
  assert.equal(stale.verified === false && stale.code, 'nonce');
  const again = (await app.evidenceFace(uuid))!;
  assert.deepEqual(await app.evidenceSelfie(uuid, { nonce: again.nonce, image: btoa('acted-face:match'), liveness: { provider: 'head-turn-v1', transcript: {} } }), { verified: true, next: 'ssn' });
  assert.deepEqual(await app.ssn(uuid, '123-45-6789'), { result: 'needs_phone', next: '/webauthn_setup?platform=true' });

  const wallet = handoff(base, nodeTransport());
  const id = (await wallet.start({ consent: true }))!;
  await wallet.begin(id);
  const nonce = (await wallet.wallet(id))!.nonce;
  const shown = await wallet.present(id, nonce, { format: 'harness', response: `apple:${nonce}` });
  assert.equal(shown.verified && shown.next, 'ssn', 'a wallet ID goes straight to the number');
  await assert.rejects(wallet.evidenceFace(id), (error: ServerError) => error.code === 'claimed', 'a wallet ID has no face step');
});

test('a server with no cold door says so, and the app falls back', async () => {
  const base = await mock({ cold: false });
  const app = handoff(base, nodeTransport());
  assert.equal(await app.start({ consent: true }), null);
  assert.equal(await app.passkeyAsk(), null);
});

test('the server starts no ID check until the person has agreed, and the app always says they did', async () => {
  const base = await mock({ digitalId: true });
  const ask = (json: unknown) => fetch(`${base}/api/app/digital_id_sessions`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Login-App': '1' }, body: JSON.stringify(json) });
  for (const body of [{}, { consent_given: false }, { consent_given: 'true' }]) {
    const answer = await ask(body);
    assert.equal(answer.status, 422);
    assert.deepEqual(await answer.json(), { error: 'consent_required' });
  }
  assert.equal((await ask({ consent_given: true })).status, 201);
  assert.ok(await handoff(base, nodeTransport()).start({ consent: true }));
});

test('an account made with a digital ID has no email, and adds one before an agency’s website takes it', async () => {
  const { connect: rendered } = await import('./pages');
  const base = await mock({ digitalId: true, fixtures: true });
  const transport = nodeTransport();
  const app = handoff(base, transport);
  const pages = rendered(base, transport);
  const uuid = (await app.start({ consent: true }))!;
  await app.begin(uuid);
  const { nonce } = (await app.wallet(uuid))!;
  await app.present(uuid, nonce, { format: 'harness', response: `apple:${nonce}` });

  const account = await pages.open('/account');
  assert.equal(account.email, null);
  assert.ok(account.links.some((link) => link.href === '/add/email'), 'the account page offers to add one');

  let page = await pages.open('/mock/agency');
  assert.equal(page.path, '/add/email');
  assert.ok(page.drawable);
  assert.match(page.body.map((b) => b.text).join(' '), /Before you continue to Bureau of Lakes and Ferries, add an email address/);
  assert.deepEqual(page.links.map((l) => l.text), ['Back to Bureau of Lakes and Ferries']);
  const [form] = page.forms;
  assert.deepEqual(form.fields.filter((f) => f.type !== 'hidden').map((f) => [f.name, f.type, f.label]), [['user[email]', 'email', 'Email']]);

  page = await pages.send(form, { values: { 'user[email]': 'not an email' }, checks: {} });
  assert.equal(page.forms[0].fields.find((f) => f.name === 'user[email]')?.error, 'Enter a valid email address', 'the error sits with its field');
  page = await pages.send(page.forms[0], { values: { 'user[email]': 'ana.lima@example.com' }, checks: {} });
  assert.equal(page.path, '/add/email/verify_email');
  assert.match(page.body[0].text ?? '', /ana\.lima@example\.com/);
  assert.equal((await pages.open('/account')).email, null, 'nothing changes until the link is opened');

  // The link opens in a browser that is signed in to nothing.
  const link = (await inbox(base)).messages[0].text.match(/https?:\S+/)![0];
  await fetch(`${base}${new URL(link).pathname}${new URL(link).search}`);
  // “I confirmed my email” asks for the same page again. It goes on, by way of the Rules of Use the first time.
  page = await pages.open('/add/email/verify_email');
  assert.equal(page.path, '/rules_of_use');
  page = await pages.send(page.forms[0], { values: {}, checks: {} });
  assert.match([page.alert, ...page.errors].join(' '), /check this box/);
  page = await pages.send(page.forms[0], { values: {}, checks: { 'rules_of_use_form[terms_accepted]=1': true } });
  assert.equal(page.path, '/account');
  const after = await pages.open('/account');
  assert.equal(after.email, 'ana.lima@example.com');
  assert.ok(!after.links.some((l) => l.href === '/add/email'));
  assert.equal((await pages.open('/mock/agency')).path, '/account', 'the agency’s website takes it now');

  page = await pages.open('/account/delete');
  assert.deepEqual(page.forms[0].fields.filter((f) => f.type !== 'hidden'), [], 'an account with no password is not asked for one');
  assert.match(page.body.map((b) => b.text).join(' '), /cannot be undone/);
});

test('a banned account’s passkey opens the page that says so, and a locked one says to wait', async () => {
  const answers = [
    [401, { signed_in: false, error: 'banned', next: '/restricted' }],
    [401, { signed_in: false, error: 'banned', next: '//elsewhere.example' }],
    [401, { signed_in: false, error: 'passkey_unknown', next: '/account' }],
    [200, { signed_in: true, next: '/rules_of_use?from=app' }],
    [429, { signed_in: false, error: 'rate_limited' }],
  ] as const;
  let at = 0;
  const server = createServer((_request, response) => {
    const [status, body] = answers[at++];
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(body));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const app = handoff(`http://127.0.0.1:${(server.address() as { port: number }).port}`, nodeTransport());
    const sign = () => app.passkeySignIn({ nonce: 'n'.repeat(32), rp: 'idp.example', challenge: 'c'.repeat(32) }, { id: 'aWQ', clientDataJSON: 'e30', authenticatorData: 'YQ', signature: 'cw' });
    assert.equal((await sign()).next, '/restricted');
    assert.equal((await sign()).next, undefined, 'never another site');
    assert.equal((await sign()).next, undefined);
    assert.deepEqual(await sign(), { signedIn: true, next: '/rules_of_use?from=app' });
    await assert.rejects(sign(), (error: { code?: string }) => error.code === 'rate_limited');
  } finally {
    server.close();
  }
});

test('the store build draws the page that makes a password to finish verifying', async () => {
  const { closed, closedScreen } = await import('./doors');
  assert.equal(closed('/manage/password', 'production'), false);
  assert.ok(!closedScreen('other', 'production') && !closedScreen('idv_enter_password', 'production'));
});
