// Takes the IRS's Fact Graph and its tax rules into the prototype, and its test cases into ours.
//   git clone https://github.com/IRS-Public/tax-withholding-estimator /tmp/twe
//   git -C /tmp/twe checkout <commit whose facts are for the year you want>
//   node scripts/make_fact_graph.mjs /tmp/twe
// The code and the rules are the IRS's, in the public domain (CC0). Only comments and spaces are taken out.
// The IRS keeps its test cases in a spreadsheet and a Scala file that turns each column into facts. This reads both,
// so a case here is the IRS's case with the IRS's answer.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { build } from 'esbuild';

const from = process.argv[2];
if (!from) throw new Error('Say where the clone of tax-withholding-estimator is.');
const expo = fileURLToPath(new URL('../', import.meta.url));
const commit = execFileSync('git', ['-C', from, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const resources = join(from, 'src/main/resources/twe');
const out = join(expo, 'phone/fact-graph');
mkdirSync(out, { recursive: true });

// The engine: the same file the IRS's site loads, with what we call kept and the rest left out.
const vendor = join(resources, 'website-static/vendor/fact-graph');
const engine = join(vendor, readdirSync(vendor).find((f) => /^factgraph-.*\.js$/.test(f)));
const origin = `IRS Fact Graph, from https://github.com/IRS-Public/tax-withholding-estimator at ${commit}. A work of the U.S. government, CC0 1.0. Not endorsed by the IRS.`;
await build({
  stdin: { contents: `export { GraphFactory, FactDictionaryFactory } from ${JSON.stringify(engine)};`, resolveDir: expo },
  bundle: true, minify: true, format: 'esm', outfile: join(out, 'engine.mjs'), banner: { js: `/* ${origin} */` }, logLevel: 'error',
});

const files = readdirSync(join(resources, 'facts')).filter((f) => f.endsWith('.xml')).sort();
const facts = files.map((f) => readFileSync(join(resources, 'facts', f), 'utf8').match(/<Facts>([\s\S]*)<\/Facts>/)[1]).join('');
const year = facts.match(/<Fact path="\/taxYear">[\s\S]*?<Int>(\d+)<\/Int>/)[1];
const xml = `<!-- ${origin} --><FactDictionaryModule><Facts>${facts.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s+/g, ' ')}</Facts></FactDictionaryModule>\n`;
writeFileSync(join(out, `tax-${year}.xml`), xml);

// The IRS's cases.
const library = await import(pathToFileURL(join(out, 'engine.mjs')));
const rules = library.FactDictionaryFactory.importFromXml(xml);
const scala = readFileSync(join(from, 'src/main/scala/gov/irs/twe/scenarios/Scenario.scala'), 'utf8');
const spec = readFileSync(join(from, 'src/test/scala/gov/irs/twe/factDictionary/scenarios/UatScenariosSpec.scala'), 'utf8');
const ids = Object.fromEntries([...scala.matchAll(/^val (\w+_ID) = "([^"]+)"/gm)].map((m) => [m[1], m[2]]));
const filled = (s) => s.replace(/\$\{?(\w+_ID)\}?/g, (_, name) => ids[name]);
const mapped = (name) => [...scala.match(new RegExp(`val ${name} = Map\\(([\\s\\S]*?)\\n\\)`))[1].matchAll(/^\s*(s?"[^"]*") -> (s?"[^"]*")/gm)].map((m) => [m[1], m[2]].map((s) => filled(s.replace(/^s?"|"$/g, ''))));
const ROWS = mapped('SHEET_ROW_TO_WRITABLE_FACT');

const readCsv = (text) => {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  return rows.filter((r) => r.length > 1);
};
const sheetName = spec.match(/CSV_ROOT \/ "([^"]+)"/)[1];
const sheet = readCsv(readFileSync(join(from, 'src/test/resources/csv', sheetName), 'utf8'));

const dollars = (s) => `${Number(s.replace(/[$, ]/g, '') || 0)}`;
const ENUMS = {
  filingStatus: { 1: 'single', 2: 'marriedFilingJointly', 3: 'marriedFilingSeparately', 4: 'headOfHousehold', 5: 'qualifiedSurvivingSpouse' },
  payFrequency: { 1: 'weekly', 2: 'biWeekly', 3: 'semiMonthly', 4: 'monthly' },
  overtimeCompensationRate: { 1.5: 'onePointFive', 2: 'two', '2.0': 'two', 0: 'onePointFive', '0.0': 'onePointFive' },
};
const kinds = new Map([...xml.matchAll(/<Fact path="([^"]+)">((?:(?!<\/Fact>).)*?)<\/Fact>/g)].flatMap(([, path, body]) => { const w = body.match(/<Writable><(\w+)/); return w ? [[path, w[1]]] : []; }));
function told(path, value) {
  const kind = kinds.get(path.replace(/#[^/]+/, '*'));
  if (!kind) throw new Error(`The rules have no ${path}`);
  if (kind === 'Boolean') return `${value === '1'}`;
  if (kind === 'Int') return `${Number(value)}`;
  if (kind === 'Enum') return ENUMS[path.split('/').at(-1)]?.[value] ?? value;
  if (kind === 'Day') { if (/^\d{4}-/.test(value)) return value; const [m, d, y] = value.split('/').map(Number); return `${y < 100 ? y + 2000 : y}-${`${m}`.padStart(2, '0')}-${`${Math.max(1, d)}`.padStart(2, '0')}`; }
  return dollars(value);
}

/** One column as facts, by the same steps as Scenario.scala. */
function scenario(column) {
  const csv = {};
  const pension = [false, false];
  let seen = false;
  for (const row of sheet) {
    let name = row[0];
    if (['Start date', 'End date', 'SS monthly benefit', 'SS monthly withholding'].includes(name) && name in csv) name += '2';
    if (name === 'Pension? (1=yes)') { if (row[column] === '1') pension[seen ? 1 : 0] = true; seen = true; }
    csv[name] = row[column];
  }
  const facts = Object.fromEntries(ROWS.map(([row, path]) => [path, csv[row]]));
  const JOBS = ['PREVIOUS_SELF_JOB_ID', 'PREVIOUS_SPOUSE_JOB_ID', 'JOB_1_ID', 'JOB_2_ID', 'JOB_3_ID', 'JOB_4_ID'].map((n) => ids[n]);
  const SE = [ids.SE_SELF_ID, ids.SE_SPOUSE_ID];
  const SS = [ids.SS_ID, ids.SS_SPOUSE_ID];
  const lists = { '/socialSecuritySources': SS, '/selfEmploymentSources': SE, '/jobs': JOBS, '/pensions': [] };
  JOBS.forEach((id, i) => { facts[`/jobs/#${id}/filerAssignment`] = [1, 4, 5].includes(i) ? 'spouse' : 'self'; });
  SE.forEach((id, i) => { facts[`/selfEmploymentSources/#${id}/filerAssignment`] = i ? 'spouse' : 'self'; });
  [1, 2].forEach((n) => {
    if (!pension[n - 1]) return;
    const id = ids[`JOB_${n}_ID`];
    lists['/pensions'].push(id);
    Object.assign(facts, { [`/jobs/#${id}/amountLastPaycheck`]: '0', [`/jobs/#${id}/yearToDateIncome`]: '0', [`/pensions/#${id}/filerAssignment`]: 'self' });
    const block = scala.match(new RegExp(`if \\(job${n}IsPension\\) \\{([\\s\\S]*?)\\n  \\}`))[1];
    for (const [, path, , row] of block.matchAll(/s"(\/pensions\/#\$JOB_\d_ID\/\w+)"\s*->\s*(csv\("([^"]+)"\))/g)) facts[filled(path)] = csv[row];
  });
  SS.forEach((id, i) => {
    const [benefit, held] = ['SS monthly benefit', 'SS monthly withholding'].map((r) => Number(dollars(csv[i ? `${r}2` : r])));
    const rate = { 0: 'zero', 0.07: 'seven', 0.1: 'ten', 0.12: 'twelve', 0.22: 'twentyTwo' }[benefit ? held / benefit : 0];
    if (!rate) throw new Error('Unknown Social Security withholding');
    facts[`/socialSecuritySources/#${id}/withheldRate`] = rate;
  });
  for (const id of JOBS.slice(0, 2)) Object.assign(facts, { [`/jobs/#${id}/writableStartDate`]: `${year}-01-01`, [`/jobs/#${id}/writableEndDate`]: `${year}-01-15` });
  facts['/secondaryFilerIsClaimedOnAnotherReturn'] = '0';
  const itemize = csv['Itemize even if smaller (1=yes)'] === '1';
  facts['/wantsStandardDeduction'] = itemize ? '0' : '1';
  const cash = dollars(csv['Cash gift to charity'] ?? '0');
  if (!itemize && /nonItemizerCharitableContributionDeductionAmount/.test(scala) && cash !== '0') facts['/nonItemizerCharitableContributionDeductionAmount'] = cash;
  const ages = [1, 2, 3, 4].map((i) => Number(csv[`Child${i}Age`]));
  const none = csv['Valid SSN (self)'] === '0' && csv['Valid SSN (spouse)'] === '0';
  const young = scala.match(/age > 0 && age < (\d+)/)[1];
  facts['/ctcEligibleDependents'] = `${none ? 0 : ages.filter((a) => a > 0 && a < young).length}`;
  facts['/odcEligibleDependents'] = `${none ? 0 : ages.filter((a) => a >= young).length}`;
  facts['/primaryFilerAge25OrOlderForEitc'] = Number(csv['User Age']) >= 25 ? '1' : '0';
  if (Number(csv['Spouse Age']) > 0) facts['/secondaryFilerAge25OrOlderForEitc'] = Number(csv['Spouse Age']) >= 25 ? '1' : '0';
  const noOvertime = (jobs) => jobs.forEach((id) => Object.assign(facts, { [`/jobs/#${id}/qualifiedTipIncome`]: '0', [`/jobs/#${id}/overtimeCompensationTotal`]: '0' }));
  if (csv['Valid SSN (self)'] === '0') noOvertime([JOBS[0], JOBS[2], JOBS[3]]);
  else if (facts['/primaryFilerAge65OrOlder'] === '1') facts['/primaryTaxpayerElectsForSeniorDeduction'] = '1';
  if (csv['Valid SSN (spouse)'] === '0') noOvertime([JOBS[1], JOBS[4], JOBS[5]]);
  else if (facts['/secondaryFilerAge65OrOlder'] === '1') facts['/secondaryTaxpayerElectsForSeniorDeduction'] = '1';
  const wrongYear = scala.match(/csv\("DateRun"\) == "([^"]+)"\) \{ taxReturns.set\("\/overrideDate", Day\("([^"]+)"/);
  if (wrongYear && csv.DateRun === wrongYear[1]) facts['/overrideDate'] = wrongYear[2];
  for (const [path, value] of Object.entries(facts)) facts[path] = told(path, value);

  const graph = () => {
    const g = library.GraphFactory.apply(rules);
    for (const [path, all] of Object.entries(lists)) for (const id of all) g.addToCollection(path, id);
    for (const [path, value] of Object.entries(facts)) { const { errorType, errorName } = g.set(path, value); if (errorType) throw new Error(`${path} ${value}: ${errorType} ${errorName}`); }
    return g;
  };
  const drop = (list, id) => { lists[list] = lists[list].filter((x) => x !== id); for (const path of Object.keys(facts)) if (path.startsWith(`${list}/#${id}/`)) delete facts[path]; };
  const first = graph();
  for (const id of JOBS) if (`${first.get(`/jobs/#${id}/income`).get}`.match(/^0(\.0+)?$/)) drop('/jobs', id);
  for (const id of lists['/jobs']) if (facts[`/jobs/#${id}/mostRecentPayDate`] === '1900-01-01') delete facts[`/jobs/#${id}/mostRecentPayDate`];
  for (const id of SE) if (Number(facts[`/selfEmploymentSources/#${id}/grossIncome`]) === 0) drop('/selfEmploymentSources', id);
  for (const id of JOBS.slice(2)) if (lists['/jobs'].includes(id)) facts[`/jobs/#${id}/isAllYear`] = 'false';
  return { lists, facts };
}

const names = sheet.find((r) => r[0] === 'Key scenario feature:');
const cases = [...spec.matchAll(/^ {2}test\("([^"]+)"\)([\s\S]*?)(?=^ {2}test\(|^extension)/gm)].map(([, name, all]) => {
  const body = all.replace(/^\s*\/\/.*$/gm, '');
  const column = names.indexOf(name);
  if (column < 0) throw new Error(`The spreadsheet has no “${name}”`);
  const given = scenario(column);
  if (/graph\.set\("\/wantsStandardDeduction", false\)/.test(body)) given.facts['/wantsStandardDeduction'] = 'false';
  // The IRS's own expected figure is the first number: an offset after it says how far its spreadsheet is off.
  const expect = Object.fromEntries([...body.matchAll(/scenario\.assert(?:Equals|Offset)\(\s*s?"([^"]+)",\s*(-?[\d.]+)/g)].map((m) => [filled(m[1]), Number(m[2])]));
  return { name, ...given, expect };
});
writeFileSync(join(expo, 'src/hosted/graph.cases.json'), `${JSON.stringify({ from: origin, year: Number(year), cases })}\n`);
console.log(`${files.length} files of rules for ${year}, ${cases.length} cases, ${cases.reduce((n, c) => n + Object.keys(c.expect).length, 0)} figures`);
