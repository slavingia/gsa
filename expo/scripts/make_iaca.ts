import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { IACA_SOURCES, importSource, type Imported } from '../src/mdoc/iaca';

async function main() {
  const args = process.argv.slice(2);
  const acceptNew = args.includes('--accept-new');
  const sandbox = args.includes('--sandbox');
  const files = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split('=') as [string, string]));
  const all: Imported[] = [];
  for (const source of IACA_SOURCES) {
    if (source.sandbox && !sandbox) continue;
    const code = source.id;
    try {
      const bytes = files[code] ? new Uint8Array(readFileSync(files[code])) : new Uint8Array(await (await fetch(source.url, { headers: { 'user-agent': 'iaca-import' } })).arrayBuffer());
      const { kept, skipped } = importSource(source, bytes, new Date(), acceptNew);
      all.push(...kept);
      for (const k of kept) console.log(`${source.id}\t${source.name}\t${k.sha256}\tuntil ${k.notAfter.slice(0, 10)}`);
      for (const s of skipped) console.log(`${source.id}\tleft out: ${s}`);
    } catch (e) {
      console.error(`${source.id}\tnot loaded: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (!all.length) throw new Error('No issuer root was loaded');
  const out = `// Written by scripts/make_iaca.ts (npm run iaca) from each state's own download. Do not edit, and do not commit:
// the states publish these roots for readers, and none of them says they may be republished.
export const IACA_LOCAL = ${JSON.stringify(all.map(({ state, name, hex }) => ({ state, name, hex })), null, 2)};
`;
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'mdoc', 'iaca.local.ts'), out);
  console.log(`Wrote src/mdoc/iaca.local.ts with ${all.length} roots. It is ignored by git.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
