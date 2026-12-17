import { execFile } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const KIND = 'aws_face_liveness';

export const LIVENESS_REGIONS = ['us-east-1', 'us-west-2', 'eu-west-1', 'ap-northeast-1', 'ap-south-1', 'sa-east-1', 'ap-southeast-5', 'ap-southeast-7'];

const CLIENT_POLICY = JSON.stringify({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 'rekognition:StartFaceLivenessSession', Resource: '*' }] });

export class ConfigError extends Error {}

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

const stamp = (at) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '');

const encode = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function sign({ method, host, path = '/', query = '', headers = {}, body = '', region, service, credentials, at }) {
  const date = stamp(at);
  const day = date.slice(0, 8);
  const all = { ...Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), String(value).trim().replace(/\s+/g, ' ')])), host, 'x-amz-date': date };
  if (credentials.sessionToken) all['x-amz-security-token'] = credentials.sessionToken;
  const names = Object.keys(all).sort();
  const canonical = [method, path, query, ...names.map((name) => `${name}:${all[name]}`), '', names.join(';'), sha256(body)].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', date, scope, sha256(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac(`AWS4${credentials.secretAccessKey}`, day), region), service), 'aws4_request');
  const signature = hmac(key, toSign).toString('hex');
  return { headers: { ...all, authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` }, canonical, toSign, signature };
}

export function formatOf(bytes) {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.length > 12 && bytes.subarray(0, 12).equals(Buffer.from([0, 0, 0, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a]))) return 'jpeg2000';
  if (bytes.length > 4 && bytes.subarray(0, 4).equals(Buffer.from([0xff, 0x4f, 0xff, 0x51]))) return 'jpeg2000';
  return null;
}

const STARTS = [Buffer.from([0xff, 0xd8, 0xff]), Buffer.from([0, 0, 0, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a]), Buffer.from([0xff, 0x4f, 0xff, 0x51])];

export function portraitIn(dg2) {
  const found = STARTS.map((start) => dg2.indexOf(start)).filter((at) => at >= 0);
  if (!found.length) return null;
  const bytes = dg2.subarray(Math.min(...found));
  return { format: formatOf(bytes), bytes };
}

export function sipsConverter(run = execFile) {
  return (bytes) =>
    new Promise((resolve, reject) => {
      const folder = mkdtempSync(join(tmpdir(), 'portrait-'));
      const done = (error, value) => {
        rmSync(folder, { recursive: true, force: true });
        if (error) reject(error);
        else resolve(value);
      };
      try {
        writeFileSync(join(folder, 'in.jp2'), bytes, { mode: 0o600 });
      } catch (error) {
        return done(error);
      }
      run('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', join(folder, 'in.jp2'), '--out', join(folder, 'out.jpg')], { timeout: 10_000 }, (error) => {
        if (error) return done(new Error('The portrait could not be converted.'));
        try {
          done(null, readFileSync(join(folder, 'out.jpg')));
        } catch {
          done(new Error('The portrait could not be converted.'));
        }
      });
    });
}

const CONVERTERS = { sips: sipsConverter };

function threshold(env, name) {
  const raw = env[name];
  if (raw === undefined || raw === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > 100) throw new ConfigError(`${name} must be a number above 0 and at most 100.`);
  return value;
}

function credentialsFrom(env, read) {
  const source = env.LOGIN_FACE_AWS_CREDENTIALS ?? '';
  if (source === 'env') {
    if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) throw new ConfigError('LOGIN_FACE_AWS_CREDENTIALS=env needs AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.');
    return { accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY, ...(env.AWS_SESSION_TOKEN ? { sessionToken: env.AWS_SESSION_TOKEN } : {}) };
  }
  if (source.startsWith('file:')) {
    let held;
    try {
      held = JSON.parse(read(source.slice(5)));
    } catch {
      throw new ConfigError('The credentials file named in LOGIN_FACE_AWS_CREDENTIALS could not be read as JSON.');
    }
    if (typeof held.accessKeyId !== 'string' || typeof held.secretAccessKey !== 'string') throw new ConfigError('The credentials file needs accessKeyId and secretAccessKey.');
    return { accessKeyId: held.accessKeyId, secretAccessKey: held.secretAccessKey, ...(typeof held.sessionToken === 'string' ? { sessionToken: held.sessionToken } : {}) };
  }
  throw new ConfigError('Live mode needs LOGIN_FACE_AWS_CREDENTIALS=env or LOGIN_FACE_AWS_CREDENTIALS=file:<path>. No profile or default chain is read.');
}

export function configure(env, read = (path) => readFileSync(path, 'utf8')) {
  if ((env.LOGIN_FACE_MATCH ?? '') === '') return null;
  if (env.LOGIN_FACE_MATCH !== 'rekognition') throw new ConfigError('LOGIN_FACE_MATCH can only be rekognition.');
  const mode = env.LOGIN_FACE_MODE;
  if (mode !== 'dry-run' && mode !== 'live') throw new ConfigError('LOGIN_FACE_MODE must be dry-run or live. There is no default.');
  const region = env.LOGIN_FACE_AWS_REGION ?? '';
  if (!LIVENESS_REGIONS.includes(region)) throw new ConfigError(`LOGIN_FACE_AWS_REGION must be one of ${LIVENESS_REGIONS.join(', ')}.`);
  const similarity = threshold(env, 'LOGIN_FACE_SIMILARITY_THRESHOLD');
  const liveness = threshold(env, 'LOGIN_FACE_LIVENESS_THRESHOLD');
  const converter = env.LOGIN_FACE_JP2_CONVERT ?? '';
  if (converter && !CONVERTERS[converter]) throw new ConfigError(`LOGIN_FACE_JP2_CONVERT can only be ${Object.keys(CONVERTERS).join(', ')}.`);
  const base = { mode, region, similarity, liveness, converter: converter || null, results: env.LOGIN_FACE_RESULTS || null, record: env.LOGIN_FACE_RECORD || null };
  if (mode === 'dry-run') return { ...base, credentials: { accessKeyId: 'DRYRUNDRYRUNDRYRUN00', secretAccessKey: 'dry-run' }, clientRole: env.LOGIN_FACE_CLIENT_ROLE_ARN || 'arn:aws:iam::000000000000:role/dry-run' };
  if (similarity === null || liveness === null) throw new ConfigError('Live mode needs LOGIN_FACE_SIMILARITY_THRESHOLD and LOGIN_FACE_LIVENESS_THRESHOLD. There are no defaults.');
  const clientRole = env.LOGIN_FACE_CLIENT_ROLE_ARN ?? '';
  if (!/^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]+$/.test(clientRole)) throw new ConfigError('Live mode needs LOGIN_FACE_CLIENT_ROLE_ARN, the role the phone streams with.');
  return { ...base, credentials: credentialsFrom(env, read), clientRole };
}

export function redact(request) {
  const body = request.body.replace(/("Bytes":")[^"]*(")/g, (_, open, close) => `${open}<image>${close}`);
  const headers = { ...request.headers, authorization: request.headers.authorization.replace(/Signature=.*/, 'Signature=<signature>') };
  delete headers['x-amz-security-token'];
  return { method: request.method, url: request.url, headers, body };
}

const UNFINISHED = { outcome: 'liveness_unavailable' };

export function decide({ status, confidence, hasReference, compared, thresholds }) {
  if (thresholds.similarity === null || thresholds.liveness === null) return { outcome: 'unavailable', reason: 'not_configured' };
  if (status !== 'SUCCEEDED') return { ...UNFINISHED, reason: `session_${String(status).toLowerCase()}` };
  if (typeof confidence !== 'number') return { ...UNFINISHED, reason: 'no_confidence' };
  if (confidence < thresholds.liveness) return { outcome: 'not_live', reason: 'below_liveness_threshold' };
  if (!hasReference) return { ...UNFINISHED, reason: 'no_reference_image' };
  if (!compared) return { outcome: 'unavailable', reason: 'not_compared' };
  const faces = compared.matches.length + compared.unmatched;
  if (faces === 0) return { outcome: 'poor_quality', reason: 'no_face_in_reference' };
  if (faces > 1) return { outcome: 'poor_quality', reason: 'more_than_one_face' };
  const similarity = compared.matches[0] ?? 0;
  return similarity >= thresholds.similarity ? { outcome: 'match', reason: 'at_or_above_threshold' } : { outcome: 'no_match', reason: 'below_similarity_threshold' };
}

class AwsError extends Error {
  constructor(type, status) {
    super(type);
    this.type = type;
    this.status = status;
  }
}

const liveTransport = (request) => fetch(request.url, { method: request.method, headers: request.headers, body: request.body, signal: AbortSignal.timeout(15_000) }).then(async (answer) => ({ status: answer.status, body: await answer.text() }));

export function createFaceCheck(config, { transport = liveTransport, now = () => Date.now(), convert = config.converter ? CONVERTERS[config.converter]() : null, write = appendFileSync, token = () => randomBytes(16).toString('hex') } = {}) {
  const live = config.mode === 'live';
  const thresholds = { similarity: config.similarity, liveness: config.liveness };

  async function call(service, headers, body, hint) {
    const host = `${service}.${config.region}.amazonaws.com`;
    const signed = sign({ method: 'POST', host, headers, body, region: config.region, service, credentials: config.credentials, at: now() });
    const request = { method: 'POST', url: `https://${host}/`, headers: signed.headers, body };
    if (config.record) write(config.record, `${JSON.stringify(redact(request))}\n`);
    if (!live) return null;
    let answer;
    try {
      answer = await transport(request, hint);
    } catch {
      throw new AwsError('NetworkError', 0);
    }
    if (answer.status !== 200) {
      let type = 'UnknownError';
      try {
        type = String(JSON.parse(answer.body).__type ?? type).split('#').pop();
      } catch {
        type = /<Code>([^<]+)<\/Code>/.exec(answer.body)?.[1] ?? type;
      }
      throw new AwsError(type, answer.status);
    }
    return answer.body;
  }

  const rekognition = async (target, payload, hint) => {
    const text = await call('rekognition', { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `RekognitionService.${target}` }, JSON.stringify(payload), hint);
    return text === null ? null : JSON.parse(text);
  };

  async function clientCredentials(hint) {
    const form = new URLSearchParams({ Action: 'AssumeRole', Version: '2011-06-15', RoleArn: config.clientRole, RoleSessionName: `liveness-${token().slice(0, 16)}`, DurationSeconds: '900', Policy: CLIENT_POLICY });
    const text = await call('sts', { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' }, form.toString().replace(/\+/g, '%20'), hint);
    if (text === null) return null;
    const field = (name) => new RegExp(`<${name}>([^<]+)</${name}>`).exec(text)?.[1];
    const made = { access_key_id: field('AccessKeyId'), secret_access_key: field('SecretAccessKey'), session_token: field('SessionToken'), expires_at: field('Expiration') };
    if (Object.values(made).some((value) => !value)) throw new AwsError('MalformedCredentials', 200);
    return made;
  }

  function note(entry) {
    if (config.results) write(config.results, `${JSON.stringify({ at: new Date(now()).toISOString(), mode: config.mode, region: config.region, thresholds, ...entry })}\n`);
    return entry;
  }

  return {
    kind: KIND,
    mode: config.mode,
    async begin(hint) {
      const started = now();
      try {
        const made = await rekognition('CreateFaceLivenessSession', { ClientRequestToken: token(), Settings: { AuditImagesLimit: 0 } }, hint);
        const credentials = await clientCredentials(hint);
        if (!live) return { ok: false, reason: 'dry_run' };
        if (!/^[0-9a-f-]{36}$/.test(String(made.SessionId))) throw new AwsError('MalformedSession', 200);
        note({ step: 'session', outcome: 'created', ms: now() - started });
        return { ok: true, capture: { kind: KIND, session_id: made.SessionId, region: config.region, credentials } };
      } catch (error) {
        note({ step: 'session', outcome: 'unavailable', reason: error instanceof AwsError ? error.type : 'error', ms: now() - started });
        return { ok: false, reason: error instanceof AwsError ? error.type : 'error' };
      }
    },
    async compare(first, second) {
      const started = now();
      try {
        const sides = [];
        for (const bytes of [first, second]) {
          const format = formatOf(bytes);
          if (!format) return note({ step: 'compare', outcome: 'unavailable', reason: 'picture_unreadable' });
          if (format === 'jpeg2000' && !convert) return note({ step: 'compare', outcome: 'unavailable', reason: 'picture_needs_conversion' });
          sides.push(format === 'jpeg2000' ? await convert(bytes) : bytes);
        }
        const answer = await rekognition('CompareFaces', { SourceImage: { Bytes: sides[0].toString('base64') }, TargetImage: { Bytes: sides[1].toString('base64') }, SimilarityThreshold: 0, QualityFilter: 'AUTO' });
        if (!live) return note({ step: 'compare', outcome: 'unavailable', reason: 'dry_run' });
        const matches = (answer.FaceMatches ?? []).map((match) => Number(match.Similarity)).sort((a, b) => b - a);
        const faces = matches.length + (answer.UnmatchedFaces ?? []).length;
        const outcome = faces !== 1 ? 'poor_quality' : thresholds.similarity === null ? 'unavailable' : matches[0] >= thresholds.similarity ? 'match' : 'no_match';
        return note({ step: 'compare', outcome, similarity: matches[0] ?? null, faces, ms: now() - started });
      } catch (error) {
        return note({ step: 'compare', outcome: 'unavailable', reason: error instanceof AwsError ? error.type : 'error', ms: now() - started });
      }
    },
    async judge(sessionId, portrait, hint) {
      const started = now();
      const timings = {};
      const finish = (verdict, scores = {}) => ({ ...verdict, ...note({ step: 'verdict', outcome: verdict.outcome, reason: verdict.reason, liveness: scores.confidence ?? null, similarity: scores.similarity ?? null, portrait_format: portrait?.format ?? null, ms: { ...timings, total: now() - started } }) });
      try {
        if (!portrait?.format) return finish({ outcome: 'unavailable', reason: 'portrait_unreadable' });
        let source = portrait.bytes;
        if (portrait.format === 'jpeg2000') {
          if (!convert) return finish({ outcome: 'unavailable', reason: 'portrait_needs_conversion' });
          const at = now();
          try {
            source = await convert(portrait.bytes);
          } catch {
            return finish({ outcome: 'unavailable', reason: 'portrait_conversion_failed' });
          }
          timings.convert = now() - at;
        }
        if (source.length > 5 * 1024 * 1024) return finish({ outcome: 'unavailable', reason: 'portrait_too_large' });
        let at = now();
        const results = await rekognition('GetFaceLivenessSessionResults', { SessionId: sessionId }, hint);
        timings.results = now() - at;
        if (!live) {
          await rekognition('CompareFaces', { SourceImage: { Bytes: source.toString('base64') }, TargetImage: { Bytes: '' }, SimilarityThreshold: 0, QualityFilter: 'AUTO' }, hint);
          return finish({ outcome: 'unavailable', reason: 'dry_run' });
        }
        const reference = results.ReferenceImage?.Bytes;
        const early = decide({ status: results.Status, confidence: results.Confidence, hasReference: !!reference, compared: { matches: [100], unmatched: 0 }, thresholds });
        if (early.outcome !== 'match') return finish(early, { confidence: results.Confidence });
        at = now();
        let answer;
        try {
          answer = await rekognition('CompareFaces', { SourceImage: { Bytes: source.toString('base64') }, TargetImage: { Bytes: reference }, SimilarityThreshold: 0, QualityFilter: 'AUTO' }, hint);
        } catch (error) {
          timings.compare = now() - at;
          if (error instanceof AwsError && error.type === 'InvalidParameterException') return finish({ outcome: 'unavailable', reason: 'no_face_in_portrait' }, { confidence: results.Confidence });
          throw error;
        }
        timings.compare = now() - at;
        const matches = (answer.FaceMatches ?? []).map((match) => Number(match.Similarity)).sort((a, b) => b - a);
        const compared = { matches, unmatched: (answer.UnmatchedFaces ?? []).length };
        return finish(decide({ status: results.Status, confidence: results.Confidence, hasReference: true, compared, thresholds }), { confidence: results.Confidence, similarity: matches[0] ?? null });
      } catch (error) {
        return finish({ outcome: 'unavailable', reason: error instanceof AwsError ? error.type : 'error' });
      }
    },
  };
}

export const REFUSALS = { no_match: 'selfie_no_match', not_live: 'selfie_not_live', poor_quality: 'selfie_quality', liveness_unavailable: 'selfie_liveness_unavailable', unavailable: 'selfie_unavailable' };

const SESSION = '0b0d5e3a-3c1f-4a54-9d0e-5f2b7a1c9e10';
const REFERENCE = Buffer.from('synthetic reference image, not a picture').toString('base64');
const BOX = { Width: 0.4, Height: 0.5, Left: 0.3, Top: 0.2 };

const json = (status, body) => ({ status, body: JSON.stringify(body) });

export const STUB_OUTCOMES = ['match', 'no_match', 'not_live', 'poor_quality', 'unavailable', 'expired'];

export function stubTransport(fixed = 'match') {
  return async (request, hint) => {
    const outcome = STUB_OUTCOMES.includes(hint) ? hint : fixed;
    const target = request.headers['x-amz-target'];
    if (request.url.startsWith('https://sts.')) {
      return { status: 200, body: '<AssumeRoleResponse xmlns="https://sts.amazonaws.com/doc/2011-06-15/"><AssumeRoleResult><Credentials><AccessKeyId>ASIASTUBSTUBSTUBSTUB</AccessKeyId><SecretAccessKey>stub-secret-not-a-key</SecretAccessKey><SessionToken>stub-session-token</SessionToken><Expiration>2030-01-01T00:15:00Z</Expiration></Credentials></AssumeRoleResult></AssumeRoleResponse>' };
    }
    if (target === 'RekognitionService.CreateFaceLivenessSession') return json(200, { SessionId: SESSION });
    if (target === 'RekognitionService.GetFaceLivenessSessionResults') {
      if (outcome === 'unavailable') return json(500, { __type: 'ThrottlingException', message: 'Slow down' });
      if (outcome === 'expired') return json(200, { SessionId: SESSION, Status: 'EXPIRED' });
      return json(200, { SessionId: SESSION, Status: 'SUCCEEDED', Confidence: outcome === 'not_live' ? 12.5 : 98.25, ReferenceImage: { BoundingBox: BOX, Bytes: REFERENCE }, AuditImages: [], Challenge: { Type: 'FaceMovementAndLightChallenge', Version: '2.0.0' }, Feedback: outcome === 'not_live' ? [{ Code: 'LOW_LIGHTING', Message: 'stub' }] : [] });
    }
    if (target === 'RekognitionService.CompareFaces') {
      if (outcome === 'poor_quality') return json(200, { SourceImageFace: { BoundingBox: BOX, Confidence: 99.9 }, FaceMatches: [], UnmatchedFaces: [] });
      if (outcome === 'no_match') return json(200, { SourceImageFace: { BoundingBox: BOX, Confidence: 99.9 }, FaceMatches: [{ Similarity: 7.5, Face: { BoundingBox: BOX, Confidence: 99.8 } }], UnmatchedFaces: [] });
      return json(200, { SourceImageFace: { BoundingBox: BOX, Confidence: 99.9 }, FaceMatches: [{ Similarity: 99.1, Face: { BoundingBox: BOX, Confidence: 99.8 } }], UnmatchedFaces: [] });
    }
    return json(400, { __type: 'UnknownOperationException' });
  };
}

export function stubFaceCheck(fixed = 'match', extra = {}) {
  const check = createFaceCheck({ mode: 'live', region: 'us-east-1', similarity: 90, liveness: 80, converter: null, results: null, record: null, credentials: { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'stub' }, clientRole: 'arn:aws:iam::000000000000:role/stub' }, { transport: stubTransport(fixed), convert: async () => Buffer.from([0xff, 0xd8, 0xff, 0xe0]), ...extra });
  return { ...check, stub: true, placeholder: (dg2) => (dg2.includes('SAMPLE. A real chip holds the face image here.') ? { format: 'jpeg', bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) } : null) };
}
