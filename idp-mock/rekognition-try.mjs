import { readFileSync } from 'node:fs';

import { configure, ConfigError, createFaceCheck } from './rekognition.mjs';

const [command, first, second] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(2);
}

let config;
try {
  config = configure(process.env);
} catch (error) {
  fail(error instanceof ConfigError ? error.message : String(error));
}
if (!config) fail('Set LOGIN_FACE_MATCH=rekognition and LOGIN_FACE_MODE=dry-run or live.');

if (command === 'plan') {
  console.log(JSON.stringify({ mode: config.mode, region: config.region, thresholds: { similarity: config.similarity, liveness: config.liveness }, client_role: config.clientRole, jp2_converter: config.converter, results_file: config.results, requests_file: config.record, sends: config.mode === 'live' ? 'pictures to Amazon Rekognition in the account these credentials belong to' : 'nothing' }, null, 2));
} else if (command === 'compare' && first && second) {
  if (config.mode === 'live') console.error(`Sending two pictures to Amazon Rekognition in ${config.region}.`);
  const check = createFaceCheck(config);
  console.log(JSON.stringify(await check.compare(readFileSync(first), readFileSync(second)), null, 2));
} else if (command === 'session') {
  const check = createFaceCheck(config);
  const begun = await check.begin();
  console.log(JSON.stringify(begun.ok ? { ok: true, session_id: begun.capture.session_id, region: begun.capture.region, credentials_expire: begun.capture.credentials.expires_at } : begun, null, 2));
} else {
  fail('Usage: node rekognition-try.mjs plan | compare <picture> <picture> | session');
}
