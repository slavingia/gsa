// Writes the published schema (schema/ at the top of the repository) from the code that reads it, so the two can't
// come apart: `npm run schema`. schema.test.ts fails when the files there are not what this would write.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { published } from '../src/hosted/schema.files';

export const at = new URL('../../schema/', import.meta.url);
mkdirSync(new URL('examples/', at), { recursive: true });
for (const [name, text] of Object.entries(published())) writeFileSync(new URL(name, at), text);
console.log(`Wrote ${Object.keys(published()).length} files to ${fileURLToPath(at)}`);
