#!/usr/bin/env node
// For the state, on its own computer.
//   node open.mjs keys <folder>                  makes two key files. Only writing.json goes to the form's server.
//   node open.mjs read <reading.json> <claims>   prints each claim as a line of JSON, oldest first
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { makeKeys, openAll } from './claims.mjs';

const [what, a, b] = process.argv.slice(2);
if (what === 'keys' && a) {
  const folder = resolve(a);
  if (folder.startsWith(fileURLToPath(new URL('../../', import.meta.url)))) throw new Error('Keep keys out of the repository');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  for (const [name, keys] of Object.entries(makeKeys())) writeFileSync(join(folder, `${name}.json`), JSON.stringify(keys), { mode: 0o600, flag: 'wx' });
  console.log(`Wrote reading.json and writing.json to ${folder}. Keep reading.json off the form’s server.`);
} else if (what === 'read' && a && b) {
  const { claims, refused } = openAll(readFileSync(b, 'utf8').split('\n').filter(Boolean), JSON.parse(readFileSync(a, 'utf8')));
  for (const claim of claims) console.log(JSON.stringify(claim));
  for (const { line, why } of refused) console.error(`Line ${line}: ${why}`);
  if (refused.length) process.exitCode = 1;
} else {
  console.error('node open.mjs keys <folder>\nnode open.mjs read <reading.json> <claims file>');
  process.exitCode = 1;
}
