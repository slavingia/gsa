#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { STATEMENTS } from './directory.mjs';
import { check } from './statement.mjs';

export async function loadDirectory(source, fetcher = fetch) {
  if (/^https?:\/\//.test(source)) {
    const response = await fetcher(new URL('/v1/directory', source));
    if (!response.ok) throw new Error(`The directory at ${source} did not answer`);
    return (await response.json()).agencies;
  }
  const kept = JSON.parse(readFileSync(source, 'utf8'));
  return kept.agencies ?? kept;
}

export async function verify({ message, file, directory, deviceKey, members, now = Date.now() }) {
  const signers = async (from) => {
    if (from.startsWith('agency:')) {
      const agency = directory.find((a) => a.id === from.slice(7));
      return agency?.key ? { key: agency.key, name: agency.name } : null;
    }
    return deviceKey ? { key: deviceKey, name: 'the person’s phone' } : null;
  };
  return check(message, { signers, file, members, now });
}

export function report(result, message) {
  const lines = [result.ok ? 'VERIFIED' : 'NOT VERIFIED'];
  if (result.signer) lines.push(`Signed by:     ${result.signer} (${result.from})`);
  if (result.at) lines.push(`Signed at:     ${result.at}`);
  if (result.room) lines.push(`Conversation:  ${result.room}`);
  if (result.kind) lines.push(`Kind:          ${result.kind}`);
  const note = message?.note;
  if (result.ok && note?.kind === 'statement') {
    lines.push(`Statement:     ${STATEMENTS[note.statement].title}`);
    for (const [field, value] of Object.entries(note.fields)) lines.push(`  ${field}: ${value}`);
  }
  if (result.ok && note?.kind === 'file') lines.push(`File:          ${note.file.name}, ${note.file.type}, ${note.file.size} bytes, SHA-256 ${note.file.sha256}`);
  if (result.ok && note?.quotes) lines.push(`Quotes:        a message from ${note.quotes.from} signed ${note.quotes.at} (${note.quotes.digest})`);
  if (result.digest) lines.push(`Digest:        ${result.digest}`);
  for (const problem of result.problems) lines.push(`Problem:       ${problem}`);
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { file: { type: 'string' }, directory: { type: 'string', default: process.env.NOTIFY_URL ?? 'http://127.0.0.1:8793' }, 'device-key': { type: 'string' }, members: { type: 'string' }, json: { type: 'boolean', default: false } },
  });
  if (positionals.length !== 1) {
    console.error('Usage: node notify/verify.mjs <message.json> [--file <the file it carries>] [--directory <service URL or directory.json>] [--device-key <jwk.json>] [--members irs,utah-dws] [--json]');
    process.exit(2);
  }
  try {
    const message = JSON.parse(readFileSync(positionals[0], 'utf8'));
    const result = await verify({
      message,
      file: values.file ? new Uint8Array(readFileSync(values.file)) : undefined,
      directory: await loadDirectory(values.directory),
      deviceKey: values['device-key'] ? JSON.parse(readFileSync(values['device-key'], 'utf8')) : undefined,
      members: values.members?.split(','),
    });
    console.log(values.json ? JSON.stringify(result, null, 2) : report(result, message));
    process.exit(result.ok ? 0 : 1);
  } catch (e) {
    console.error(`NOT VERIFIED\nProblem:       ${e.message}`);
    process.exit(1);
  }
}
