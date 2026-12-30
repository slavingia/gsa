// Uploads an Android App Bundle to a Google Play track through the Google Play Developer API, with no dependencies.
// It reads a service account's JSON key from the file named by GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, signs a short-lived
// RS256 token with it, trades that for an access token, opens an edit, uploads the bundle, puts it on a track and
// commits. Nothing it reads is printed. API: https://developers.google.com/android-publisher/api-ref/rest/v3/edits
//
//   GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=/path/key.json node scripts/play-upload.mjs <package> <bundle.aab> [--track internal] [--status draft]
//
// The status is `draft` unless asked, because Play accepts only a draft release for an app that has never been
// published. `completed` rolls the release out to everyone on the track.
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const API = 'https://androidpublisher.googleapis.com';
const TOKEN = 'https://oauth2.googleapis.com/token';
const STATUSES = ['draft', 'completed', 'inProgress', 'halted'];

const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

/** The signed request for an access token (a JWT bearer grant, RFC 7523). `now` is in seconds. */
export function assertion(account, now) {
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claims = b64({ iss: account.client_email, scope: SCOPE, aud: account.token_uri ?? TOKEN, iat: now, exp: now + 600 });
  const signature = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(account.private_key).toString('base64url');
  return `${head}.${claims}.${signature}`;
}

async function call(fetcher, url, init, what) {
  const response = await fetcher(url, init);
  const text = await response.text();
  if (!response.ok) {
    let reason = '';
    try {
      reason = JSON.parse(text).error?.message ?? '';
    } catch {}
    throw new Error(`${what} failed with ${response.status}${reason ? `: ${reason}` : ''}`);
  }
  return text ? JSON.parse(text) : {};
}

/** Opens an edit, uploads the bundle, assigns it to the track and commits. Returns the version code. */
export async function upload({ account, packageName, bundle, track = 'internal', status = 'draft', fetcher = fetch, now = () => Math.floor(Date.now() / 1000) }) {
  if (!STATUSES.includes(status)) throw new Error(`status must be one of ${STATUSES.join(', ')}`);
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(packageName)) throw new Error('packageName is not a package name');
  if (!/^[A-Za-z0-9_-]+$/.test(track)) throw new Error('track is not a track name');
  const form = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: assertion(account, now()) });
  const { access_token: token } = await call(fetcher, account.token_uri ?? TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form }, 'Getting an access token');
  if (!token) throw new Error('Getting an access token returned none');
  const auth = { authorization: `Bearer ${token}` };
  const app = `${API}/androidpublisher/v3/applications/${packageName}`;
  const edit = await call(fetcher, `${app}/edits`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: '{}' }, 'Opening an edit');
  if (!edit.id) throw new Error('Opening an edit returned no id');
  const sent = await call(fetcher, `${API}/upload/androidpublisher/v3/applications/${packageName}/edits/${edit.id}/bundles?uploadType=media`, { method: 'POST', headers: { ...auth, 'content-type': 'application/octet-stream' }, body: bundle }, 'Uploading the bundle');
  if (!Number.isInteger(sent.versionCode)) throw new Error('Uploading the bundle returned no version code');
  await call(fetcher, `${app}/edits/${edit.id}/tracks/${track}`, { method: 'PUT', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ track, releases: [{ status, versionCodes: [String(sent.versionCode)] }] }) }, 'Assigning the bundle to the track');
  await call(fetcher, `${app}/edits/${edit.id}:commit`, { method: 'POST', headers: auth }, 'Committing the edit');
  return sent.versionCode;
}

async function main(argv) {
  const rest = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--track' || argv[i] === '--status') options[argv[i].slice(2)] = argv[++i];
    else rest.push(argv[i]);
  }
  const [packageName, file] = rest;
  const keyFile = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!packageName || !file || !keyFile) {
    console.error('Usage: GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=<key.json> node scripts/play-upload.mjs <package> <bundle.aab> [--track internal] [--status draft]');
    return 2;
  }
  const account = JSON.parse(readFileSync(keyFile, 'utf8'));
  if (!account.client_email || !account.private_key) throw new Error('The service account file has no client_email or private_key');
  const code = await upload({ account, packageName, bundle: readFileSync(file), track: options.track, status: options.status });
  console.log(`Uploaded ${file} as version code ${code} to the ${options.track ?? 'internal'} track of ${packageName}.`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    console.error(error.message);
    process.exit(1);
  });
}
