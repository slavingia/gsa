import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';

import { FLAGS, on, PRODUCTION_EXCLUDED, PRODUCTION_MODULES, PRODUCTION_ROUTES, profileOf, type Flag } from './flags';
import { ABOUT, PROFILES } from './profiles';

const ROOT = resolve(__dirname, '..');
const ROUTES = join(ROOT, PROFILES.production.routes);

const routeFiles = () => readdirSync(ROUTES).filter((name) => /\.tsx?$/.test(name));

function resolveImport(from: string, spec: string): string[] {
  const base = resolve(dirname(from), spec);
  const found: string[] = [];
  for (const end of ['.ts', '.tsx', '.web.ts', '.web.tsx', '.native.ts', '.native.tsx', '.ios.ts', '.ios.tsx', '.android.ts', '.android.tsx', '/index.ts', '/index.tsx']) {
    if (existsSync(base + end)) found.push(base + end);
  }
  if (existsSync(base) && statSync(base).isFile()) found.push(base);
  return found;
}

function reach(entries: string[]) {
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    const code = readFileSync(file, 'utf8');
    const specs = [...code.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"](\.[^'"]+)['"]/gm), ...code.matchAll(/^\s*import\s+['"](\.[^'"]+)['"]/gm), ...code.matchAll(/(?:require|import)\(\s*['"](\.[^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    for (const spec of specs) {
      const targets = resolveImport(file, spec);
      assert.ok(targets.length, `${relative(ROOT, file)} imports ${spec}, which was not found`);
      queue.push(...targets);
    }
  }
  return [...seen].map((file) => relative(ROOT, file)).sort();
}

test('every flag says what it is in both profiles, and the concept keeps what it had', () => {
  for (const [name, flag] of Object.entries(FLAGS)) {
    assert.equal(typeof flag.concept, 'boolean', name);
    assert.equal(typeof flag.production, 'boolean', name);
    assert.ok(ABOUT[name as Flag].length > 10, name);
  }
  const offInConcept = Object.keys(FLAGS).filter((name) => !on(name as Flag, 'concept'));
  assert.deepEqual(offInConcept.sort(), ['deviceAttestation', 'deviceKey']);
  assert.deepEqual(
    Object.keys(FLAGS).filter((name) => on(name as Flag, 'production')).sort(),
    ['accountManagement', 'createAccount', 'deviceAttestation', 'deviceKey', 'passportChip', 'signIn'],
  );
  assert.equal(profileOf(undefined), 'concept');
  assert.equal(profileOf('anything else'), 'concept');
  assert.equal(profileOf('production'), 'production');
});

test('the production profile has only the routes on its list, each behind a flag that is on', () => {
  const names = routeFiles().map((name) => name.replace(/\.tsx?$/, ''));
  assert.deepEqual(names.sort(), Object.keys(PRODUCTION_ROUTES).sort());
  assert.ok(!readdirSync(ROUTES).some((name) => statSync(join(ROUTES, name)).isDirectory()), 'no nested routes or tab groups');
  for (const [route, flag] of Object.entries(PRODUCTION_ROUTES)) assert.ok(on(flag, 'production'), `${route} needs ${flag}`);
});

test('a link from outside the production app always lands on its first screen', async () => {
  const { redirectSystemPath } = await import('./login/app/+native-intent');
  assert.equal(redirectSystemPath(), '/');
  const config = readFileSync(join(ROOT, 'app.config.ts'), 'utf8');
  assert.match(config, /scheme: undefined/);
  for (const name of routeFiles()) assert.doesNotMatch(readFileSync(join(ROUTES, name), 'utf8'), /useLocalSearchParams|useGlobalSearchParams|EXPO_PUBLIC_START_AT/, `${name} reads a start parameter`);
});

test('the production app reaches only the modules on its list, and none of the wallet', () => {
  const reached = reach(routeFiles().map((name) => join(ROUTES, name)));
  const allowed = (file: string) => PRODUCTION_MODULES.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
  assert.deepEqual(reached.filter((file) => !allowed(file)), []);
  assert.deepEqual(reached.filter((file) => PRODUCTION_EXCLUDED.includes(file)), []);
  for (const banned of ['src/profiles.ts', 'src/store.ts', 'src/data.ts', 'src/scenarios.ts', 'src/idp/client.ts', 'src/idp/mock-inbox.tsx']) assert.ok(!reached.includes(banned), banned);
  assert.ok(!reached.some((file) => file.startsWith('src/app/')), 'no concept route');
  assert.ok(reached.includes('src/chip/nfc.ts') && reached.includes('src/login/credential.ts'));
});
