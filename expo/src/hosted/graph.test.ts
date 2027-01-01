import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { makeEngine, type Library } from './graph';

const folder = join(__dirname, '../../phone/fact-graph');
const { cases, year } = JSON.parse(readFileSync(join(__dirname, 'graph.cases.json'), 'utf8')) as { year: number; cases: { name: string; lists: Record<string, string[]>; facts: Record<string, string>; expect: Record<string, number> }[] };
const engine = (async () => makeEngine(await import(pathToFileURL(join(folder, 'engine.mjs')).href) as Library, readFileSync(join(folder, `tax-${year}.xml`), 'utf8')))();

test('the engine gives the IRS’s own answer in every one of its test cases', async () => {
  const { work } = await engine;
  const wrong = cases.flatMap(({ name, expect, ...given }) => {
    const out = work(given);
    const got = Object.fromEntries(Object.keys(expect).map((path) => [path, 'read' in out ? out.read(path) : `refused at ${out.refused}`]));
    return Object.entries(expect).filter(([path, value]) => got[path] !== value).map(([path, value]) => `${name}: ${path} is ${got[path]}, and the IRS has ${value}`);
  });
  assert.deepEqual(wrong, []);
  assert.ok(cases.length > 80);
});
