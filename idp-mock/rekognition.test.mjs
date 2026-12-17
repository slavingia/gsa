import assert from 'node:assert/strict';
import { test } from 'node:test';

import { configure, ConfigError, createFaceCheck, decide, formatOf, portraitIn, redact, sign, stubFaceCheck, stubTransport } from './rekognition.mjs';

const VECTOR = { region: 'us-east-1', service: 'service', credentials: { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' }, at: Date.parse('2015-08-30T12:36:00Z'), host: 'example.amazonaws.com' };

test('the signature matches the get-vanilla vector AWS publishes', () => {
  const signed = sign({ ...VECTOR, method: 'GET' });
  assert.equal(signed.canonical, 'GET\n/\n\nhost:example.amazonaws.com\nx-amz-date:20150830T123600Z\n\nhost;x-amz-date\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(signed.toSign, 'AWS4-HMAC-SHA256\n20150830T123600Z\n20150830/us-east-1/service/aws4_request\nbb579772317eb040ac9ed261061d46c1f17a8133879d6129b6e1c25292927e63');
  assert.equal(signed.signature, '5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31');
  assert.equal(signed.headers.authorization, 'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31');
});

test('the signature matches the post-x-www-form-urlencoded vector AWS publishes, body signed', () => {
  const body = 'Param1=value1';
  const signed = sign({ ...VECTOR, method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': '13', 'X-Amz-Content-Sha256': '9095672bbd1f56dfc5b65f3e153adc8731a4a654192329106275f4c7b24d0b6e' } });
  assert.equal(signed.toSign.split('\n')[3], 'b1edd1d03544c25390e32085d55b57acc9a3961bb59415ff86c45c3d89d16cfb');
  assert.equal(signed.signature, 'd3875051da38690788ef43de4db0d8f280229d82040bfac253562e56c3f20e0b');
});

test('a session token is signed as a header', () => {
  const signed = sign({ ...VECTOR, method: 'GET', credentials: { ...VECTOR.credentials, sessionToken: 'token' } });
  assert.match(signed.headers.authorization, /SignedHeaders=host;x-amz-date;x-amz-security-token,/);
});

const LIVE = { LOGIN_FACE_MATCH: 'rekognition', LOGIN_FACE_MODE: 'live', LOGIN_FACE_AWS_REGION: 'us-east-1', LOGIN_FACE_AWS_CREDENTIALS: 'env', AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE', AWS_SECRET_ACCESS_KEY: 'secret', LOGIN_FACE_SIMILARITY_THRESHOLD: '90', LOGIN_FACE_LIVENESS_THRESHOLD: '80', LOGIN_FACE_CLIENT_ROLE_ARN: 'arn:aws:iam::123456789012:role/login-liveness-client' };

test('it is off unless asked for, and live mode refuses to start on anything left unsaid', () => {
  assert.equal(configure({}), null);
  assert.equal(configure({ AWS_ACCESS_KEY_ID: 'x', AWS_SECRET_ACCESS_KEY: 'y', AWS_PROFILE: 'default' }), null);
  const without = (name) => Object.fromEntries(Object.entries(LIVE).filter(([key]) => key !== name));
  for (const name of ['LOGIN_FACE_MODE', 'LOGIN_FACE_AWS_REGION', 'LOGIN_FACE_AWS_CREDENTIALS', 'AWS_SECRET_ACCESS_KEY', 'LOGIN_FACE_SIMILARITY_THRESHOLD', 'LOGIN_FACE_LIVENESS_THRESHOLD', 'LOGIN_FACE_CLIENT_ROLE_ARN']) assert.throws(() => configure(without(name)), ConfigError, name);
  assert.throws(() => configure({ ...LIVE, LOGIN_FACE_AWS_REGION: 'us-gov-west-1' }), /must be one of/);
  assert.throws(() => configure({ ...LIVE, LOGIN_FACE_MATCH: 'other' }), ConfigError);
  assert.throws(() => configure({ ...LIVE, LOGIN_FACE_SIMILARITY_THRESHOLD: '0' }), ConfigError);
  assert.throws(() => configure({ ...LIVE, LOGIN_FACE_JP2_CONVERT: 'rm' }), ConfigError);
  const live = configure(LIVE);
  assert.deepEqual([live.mode, live.region, live.similarity, live.liveness, live.credentials.accessKeyId], ['live', 'us-east-1', 90, 80, 'AKIDEXAMPLE']);
  const filed = configure({ ...LIVE, LOGIN_FACE_AWS_CREDENTIALS: 'file:/nowhere/keys.json' }, (path) => (path === '/nowhere/keys.json' ? '{"accessKeyId":"AKIDFILE","secretAccessKey":"s","sessionToken":"t"}' : ''));
  assert.deepEqual(filed.credentials, { accessKeyId: 'AKIDFILE', secretAccessKey: 's', sessionToken: 't' });
});

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const JP2 = Buffer.from([0, 0, 0, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a, 9, 9]);

test('a portrait is found inside a data group by its first bytes', () => {
  assert.equal(formatOf(JPEG), 'jpeg');
  assert.equal(formatOf(JP2), 'jpeg2000');
  assert.equal(formatOf(Buffer.from([0xff, 0x4f, 0xff, 0x51, 0])), 'jpeg2000');
  assert.equal(formatOf(Buffer.from('nothing')), null);
  const group = Buffer.concat([Buffer.from([0x75, 0x82, 0x01, 0x00, 0x7f, 0x61]), JP2]);
  assert.deepEqual(portraitIn(group), { format: 'jpeg2000', bytes: JP2 });
  assert.equal(portraitIn(Buffer.from('no picture here')), null);
});

test('a dry run signs and records every request, sends nothing and passes nobody', async () => {
  const lines = [];
  let sent = 0;
  const config = configure({ LOGIN_FACE_MATCH: 'rekognition', LOGIN_FACE_MODE: 'dry-run', LOGIN_FACE_AWS_REGION: 'us-west-2', LOGIN_FACE_RECORD: 'requests.jsonl' });
  const check = createFaceCheck(config, { transport: async () => (sent += 1), write: (_, line) => lines.push(JSON.parse(line)), now: () => Date.parse('2026-12-16T00:00:00Z') });
  assert.deepEqual(await check.begin(), { ok: false, reason: 'dry_run' });
  const verdict = await check.judge('0b0d5e3a-3c1f-4a54-9d0e-5f2b7a1c9e10', { format: 'jpeg', bytes: JPEG });
  assert.deepEqual([verdict.outcome, verdict.reason], ['unavailable', 'dry_run']);
  assert.equal(sent, 0);
  assert.deepEqual(lines.map((line) => line.headers['x-amz-target'] ?? 'sts'), ['RekognitionService.CreateFaceLivenessSession', 'sts', 'RekognitionService.GetFaceLivenessSessionResults', 'RekognitionService.CompareFaces']);
  assert.ok(lines.every((line) => line.url.endsWith('.us-west-2.amazonaws.com/') && line.headers.authorization.endsWith('Signature=<signature>') && line.headers['x-amz-date'] === '20261216T000000Z'));
  assert.match(lines[1].body, /Action=AssumeRole&Version=2011-06-15&RoleArn=.*&DurationSeconds=900&Policy=.*rekognition%3AStartFaceLivenessSession/);
  assert.ok(!/CompareFaces|GetFaceLiveness|CreateFaceLiveness/.test(decodeURIComponent(lines[1].body)));
  assert.deepEqual(JSON.parse(lines[3].body), { SourceImage: { Bytes: '<image>' }, TargetImage: { Bytes: '<image>' }, SimilarityThreshold: 0, QualityFilter: 'AUTO' });
});

test('what is recorded holds no picture, no signature and no session token', () => {
  const shown = redact({ method: 'POST', url: 'https://rekognition.us-east-1.amazonaws.com/', headers: { authorization: 'AWS4-HMAC-SHA256 Credential=A/x, SignedHeaders=host, Signature=abc123', 'x-amz-security-token': 'secret-token' }, body: JSON.stringify({ SourceImage: { Bytes: '/9j/AAAA' }, TargetImage: { Bytes: 'iVBORw0' } }) });
  assert.ok(!/\/9j\/|iVBOR|abc123|secret-token/.test(JSON.stringify(shown)));
});

const PORTRAIT = { format: 'jpeg', bytes: JPEG };
const SESSION = '0b0d5e3a-3c1f-4a54-9d0e-5f2b7a1c9e10';

test('the server hands the phone a session and credentials that can only stream', async () => {
  const seen = [];
  const inner = stubTransport();
  const check = stubFaceCheck('match', { transport: (request, hint) => (seen.push(request), inner(request, hint)) });
  const begun = await check.begin();
  assert.deepEqual(begun, { ok: true, capture: { kind: 'aws_face_liveness', session_id: SESSION, region: 'us-east-1', credentials: { access_key_id: 'ASIASTUBSTUBSTUBSTUB', secret_access_key: 'stub-secret-not-a-key', session_token: 'stub-session-token', expires_at: '2030-01-01T00:15:00Z' } } });
  const policy = JSON.parse(new URLSearchParams(seen[1].body).get('Policy'));
  assert.deepEqual(policy.Statement, [{ Effect: 'Allow', Action: 'rekognition:StartFaceLivenessSession', Resource: '*' }]);
  assert.deepEqual(JSON.parse(seen[0].body).Settings, { AuditImagesLimit: 0 });
});

test('each answer AWS can give ends in one outcome, and only scores are written down', async () => {
  const written = [];
  const check = stubFaceCheck('match', { write: (_, line) => written.push(line) });
  const outcomes = {};
  for (const said of ['match', 'no_match', 'not_live', 'poor_quality', 'unavailable', 'expired']) {
    const verdict = await check.judge(SESSION, PORTRAIT, said);
    outcomes[said] = [verdict.outcome, verdict.reason, verdict.liveness, verdict.similarity];
  }
  assert.deepEqual(outcomes, {
    match: ['match', 'at_or_above_threshold', 98.25, 99.1],
    no_match: ['no_match', 'below_similarity_threshold', 98.25, 7.5],
    not_live: ['not_live', 'below_liveness_threshold', 12.5, null],
    poor_quality: ['poor_quality', 'no_face_in_reference', 98.25, null],
    unavailable: ['unavailable', 'ThrottlingException', null, null],
    expired: ['liveness_unavailable', 'session_expired', null, null],
  });
  assert.equal(written.length, 0);
  const kept = [];
  const noted = createFaceCheck({ mode: 'live', region: 'us-east-1', similarity: 90, liveness: 80, converter: null, results: 'results.jsonl', record: null, credentials: { accessKeyId: 'A', secretAccessKey: 'b' }, clientRole: 'arn:aws:iam::000000000000:role/stub' }, { transport: stubTransport(), write: (_, line) => kept.push(JSON.parse(line)) });
  await noted.judge(SESSION, PORTRAIT);
  assert.deepEqual(Object.keys(kept[0]).sort(), ['at', 'liveness', 'mode', 'ms', 'outcome', 'portrait_format', 'reason', 'region', 'similarity', 'step', 'thresholds']);
  assert.deepEqual([kept[0].outcome, kept[0].liveness, kept[0].similarity, kept[0].thresholds], ['match', 98.25, 99.1, { similarity: 90, liveness: 80 }]);
});

test('a JPEG 2000 portrait is converted before it is compared, or the check says it cannot', async () => {
  const none = stubFaceCheck('match', { convert: null });
  assert.equal((await none.judge(SESSION, { format: 'jpeg2000', bytes: JP2 })).reason, 'portrait_needs_conversion');
  const sent = [];
  const inner = stubTransport();
  const converting = stubFaceCheck('match', { convert: async () => JPEG, transport: (request, hint) => (sent.push(request), inner(request, hint)) });
  assert.equal((await converting.judge(SESSION, { format: 'jpeg2000', bytes: JP2 })).outcome, 'match');
  assert.equal(JSON.parse(sent[1].body).SourceImage.Bytes, JPEG.toString('base64'));
  const failing = stubFaceCheck('match', { convert: async () => Promise.reject(new Error('no')) });
  assert.equal((await failing.judge(SESSION, { format: 'jpeg2000', bytes: JP2 })).reason, 'portrait_conversion_failed');
  assert.equal((await none.judge(SESSION, null)).reason, 'portrait_unreadable');
});

test('nothing passes without both thresholds, a finished session, a reference picture and exactly one face', () => {
  const thresholds = { similarity: 90, liveness: 80 };
  const good = { status: 'SUCCEEDED', confidence: 95, hasReference: true, compared: { matches: [95], unmatched: 0 }, thresholds };
  assert.equal(decide(good).outcome, 'match');
  assert.equal(decide({ ...good, thresholds: { similarity: null, liveness: 80 } }).reason, 'not_configured');
  assert.equal(decide({ ...good, thresholds: { similarity: 90, liveness: null } }).reason, 'not_configured');
  for (const status of ['CREATED', 'IN_PROGRESS', 'FAILED', 'EXPIRED', undefined]) assert.equal(decide({ ...good, status }).outcome, 'liveness_unavailable');
  assert.equal(decide({ ...good, confidence: undefined }).outcome, 'liveness_unavailable');
  assert.equal(decide({ ...good, confidence: 79.99 }).outcome, 'not_live');
  assert.equal(decide({ ...good, confidence: 80 }).outcome, 'match');
  assert.equal(decide({ ...good, hasReference: false }).outcome, 'liveness_unavailable');
  assert.equal(decide({ ...good, compared: null }).outcome, 'unavailable');
  assert.equal(decide({ ...good, compared: { matches: [89.99], unmatched: 0 } }).outcome, 'no_match');
  assert.equal(decide({ ...good, compared: { matches: [99, 99], unmatched: 0 } }).outcome, 'poor_quality');
  assert.equal(decide({ ...good, compared: { matches: [99], unmatched: 1 } }).outcome, 'poor_quality');
});

test('a network failure or an answer in no known shape is unavailable, never a pass', async () => {
  const down = stubFaceCheck('match', { transport: async () => Promise.reject(new Error('offline')) });
  assert.deepEqual(await down.begin(), { ok: false, reason: 'NetworkError' });
  assert.deepEqual([(await down.judge(SESSION, PORTRAIT)).outcome, (await down.judge(SESSION, PORTRAIT)).reason], ['unavailable', 'NetworkError']);
  const odd = stubFaceCheck('match', { transport: async () => ({ status: 200, body: '{}' }) });
  assert.equal((await odd.begin()).ok, false);
  assert.equal((await odd.judge(SESSION, PORTRAIT)).outcome, 'liveness_unavailable');
  const denied = stubFaceCheck('match', { transport: async () => ({ status: 400, body: '{"__type":"com.amazonaws.rekognition#AccessDeniedException"}' }) });
  assert.equal((await denied.judge(SESSION, PORTRAIT)).reason, 'AccessDeniedException');
});
