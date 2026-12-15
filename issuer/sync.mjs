#!/usr/bin/env node
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SHARED = ['bytes.mjs', 'jose.mjs', 'x509.mjs', 'cbor.mjs', 'sdjwt.mjs', 'mdoc.mjs', 'status.mjs', 'profiles.mjs', 'provider.mjs', 'core.mjs', 'wallet.mjs', 'core.d.mts', 'wallet.d.mts', 'profiles.d.mts'];
export const here = (name) => fileURLToPath(new URL(name, import.meta.url));
export const there = (name) => fileURLToPath(new URL(`../expo/src/issuance/kit/${name}`, import.meta.url));

export const drifted = () =>
  SHARED.filter((name) => {
    try {
      return readFileSync(here(name), 'utf8') !== readFileSync(there(name), 'utf8');
    } catch {
      return true;
    }
  });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(there(''), { recursive: true });
  for (const name of SHARED) copyFileSync(here(name), there(name));
  console.log(`Copied ${SHARED.length} files into the app.`);
}
