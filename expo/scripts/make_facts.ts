import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { AGENCIES, COMING, FACTS, freshness, lineChip, pickerOrder } from '../src/verifier/facts';

const shape = { status: 'Yes or no', threshold: 'Yes or no against a line', value: 'The number is shown' };
const bits = { status: 'value disclosed', threshold: 'range proof', value: 'value disclosed' };

function valid(f: (typeof FACTS)[number]) {
  const { window, until, why } = freshness(f);
  const rule = window !== undefined ? `Attested in the last ${window} days` : until ? 'Before its valid-until date' : 'Does not change, no date check';
  return `${rule}. ${why}.`;
}

export function factsTable() {
  const rows = [...pickerOrder, 'utah' as const].flatMap((agency) => FACTS.filter((f) => f.agency === agency).map((f) => {
    const lines = f.shape === 'threshold' ? f.lines.map((line) => lineChip(f, line)).join(', ') : '—';
    const proof = f.shape === 'threshold' ? `${f.bits}-bit ${bits.threshold}` : bits[f.shape];
    return `| ${f.code} | ${AGENCIES[agency].name} | ${f.name} | ${shape[f.shape]} | ${lines} | ${proof} | ${valid(f)} | ${f.checks} |`;
  }));
  const later = COMING.flatMap((group) => group.facts.map((f) => `| ${group.title} | ${f.name} | ${f.source} | ${f.why} |`));
  return [
    '| Code | Signed by | Fact | Answer | Lines offered | Proof | Valid now means | Who checks this today |',
    '| ---: | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    `${FACTS.length} facts from ${pickerOrder.length + 1} sample issuers. One person can ask another for all but Utah’s, which is shown only from the wallet. These can’t be asked yet, and the picker says why:`,
    '',
    '| Tier | Fact | Source | Why it waits, or who would check it |',
    '| --- | --- | --- | --- |',
    ...later,
  ].join('\n');
}

const [open, close] = ['<!-- facts:start -->', '<!-- facts:end -->'];

export function inStep(text: string) {
  return text.includes(`${open}\n${factsTable()}\n${close}`);
}

if (process.argv[1]?.endsWith('make_facts.ts')) {
  const path = join(process.cwd(), 'VERIFY.md');
  const text = readFileSync(path, 'utf8');
  const [before, rest] = text.split(open);
  writeFileSync(path, `${before}${open}\n${factsTable()}\n${close}${rest.split(close)[1]}`);
}
