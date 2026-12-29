import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

// America's native build, with the IRS app's address set when it was built. A Map stands in for the file.
const require = createRequire(import.meta.url);
require('tsx/cjs');
require('./stub-images.cjs');
process.env.EXPO_PUBLIC_IRS_APP = 'irs://agency/';
const opened = [];
const files = new Map();
let refuse = false;
const stub = (id, exports) => { require.cache[require.resolve(id)] = { loaded: true, exports }; };
stub('react', { useSyncExternalStore: (_, get) => get() });
stub('react-native', {
  Platform: { OS: 'ios' },
  Linking: { openURL: async (url) => { if (refuse) throw new Error('No app for this link'); opened.push(url); } },
});
stub('expo-file-system', {
  Paths: { document: 'documents' },
  File: class {
    constructor(folder, name) { this.name = `${folder}/${name}`; }
    get exists() { return files.has(this.name); }
    create() {}
    async write(text) { files.set(this.name, text); }
    textSync() { return files.get(this.name); }
    delete() { files.delete(this.name); }
  },
});
stub('../src/proof/simulator', { returnSignIn: async () => {} });

const fresh = () => {
  for (const id of ['../src/store', '../src/verifier/apps', '../src/verifier/errand']) delete require.cache[require.resolve(id)];
  return { store: require('../src/store'), apps: require('../src/verifier/apps') };
};
const { RETURNS, answer, askBytes, newAsk } = require('../src/verifier/handoff');
const { fact } = require('../src/verifier/facts');
const { agencySecret, sampleRecords } = require('../src/verifier/samples');
const { b64u } = require('../src/online/b64');

const records = sampleRecords('rosa', false);
const asking = (apps) => newAsk('irs', records.subject, [fact('household-size'), fact('agi')], apps.ownAddress());
// The IRS app's demo service trusts America's native address. The stand-in's signer is told the same here.
const signed = (ask, status = 'facts') => {
  if (!RETURNS.includes(ask.back)) RETURNS.push(ask.back);
  return b64u(answer(ask, records, agencySecret('irs', 'transport'), status));
};
const tick = () => new Promise((done) => setTimeout(done, 0));

test('America opens the IRS app by its scheme, and only an answer to that request ticks the row', async () => {
  const { store, apps } = fresh();
  assert.equal(apps.agencyApp('irs'), 'irs://agency/');
  assert.equal(apps.agencyApp('ssa'), null);
  assert.equal(apps.ownAddress(), 'america-concept://checklist');
  store.chooseScenario('need');
  assert.equal(store.useWallet().errand.need, '1.7.1.d.6_3p135_16');

  const ask = asking(apps);
  assert.equal(store.leaveForAgency(ask), true);
  await tick();
  assert.deepEqual(opened.splice(0), [`irs://agency/?ask=${b64u(askBytes(ask))}`]);
  assert.equal(store.useWallet().errand.ask, ask);
  assert.equal(files.size, 1);

  // Not one of America's links: left to the sign-in handler.
  assert.equal(store.arriveAtChecklist('walletconcept://sign-in?x=1', false), undefined);

  const other = asking(apps);
  assert.equal(store.arriveAtChecklist(`america-concept://checklist#back=${signed(other)}`, false), null);
  assert.match(store.useWallet().errand.refused, /didn’t come from the IRS app for this request/);
  assert.equal(store.useWallet().facts.includes('irs'), false);
  assert.equal(files.size, 0);

  assert.equal(store.leaveForAgency(ask), true);
  await tick();
  const back = `america-concept://checklist#back=${signed(ask)}`;
  assert.equal(store.arriveAtChecklist(back, false), null);
  const wallet = store.useWallet();
  assert.equal(wallet.facts.includes('irs'), true);
  assert.equal(wallet.errand.ask, null);
  assert.equal(wallet.errand.refused, null);
  assert.deepEqual(Object.keys(wallet.received).sort(), ['irs.agi', 'irs.household']);

  // The same answer again finds no open request and changes nothing.
  const log = wallet.log.length;
  assert.equal(store.arriveAtChecklist(back, false), null);
  assert.equal(store.useWallet().log.length, log);
});

test('the answer lands on the checklist when America was closed while the IRS app answered', async () => {
  let { store, apps } = fresh();
  store.chooseScenario('need');
  const ask = asking(apps);
  assert.equal(store.leaveForAgency(ask), true);
  await tick();
  opened.splice(0);

  ({ store } = fresh());
  assert.equal(store.useWallet().errand?.ask ?? null, null);
  assert.equal(store.arriveAtChecklist(`america-concept://checklist#back=${signed(ask, 'refused')}`, true), '/');
  assert.equal(store.takeLanding(), '/checklist');
  assert.equal(store.useWallet().personaId, 'rosa');
  assert.match(store.useWallet().errand.refused, /couldn’t answer this request/);
  assert.equal(files.size, 0);

  // A cold start by a stray answer, with nothing kept, opens America as usual.
  ({ store } = fresh());
  assert.equal(store.arriveAtChecklist(`america-concept://checklist#back=${signed(ask)}`, true), '/');
  assert.equal(store.useWallet().facts.includes('irs'), false);
});

test('a code passed on from the IRS app opens What to bring, and a link that does not open says so', async () => {
  const { store, apps } = fresh();
  store.chooseScenario('rosa-verified');
  assert.equal(store.arriveAtChecklist('america-concept://checklist?need=1.2.1.d.6_3p130', false), '/need');
  assert.equal(store.useWallet().errand.need, '1.2.1.d.6_3p130');
  assert.equal(store.arriveAtChecklist('america-concept://checklist?need=<script>', false), null);
  assert.equal(store.useWallet().errand.need, '1.2.1.d.6_3p130');

  refuse = true;
  const ask = asking(apps);
  assert.equal(store.leaveForAgency(ask), true);
  await tick();
  await tick();
  refuse = false;
  assert.equal(opened.length, 0);
  assert.equal(store.useWallet().errand.ask, null);
  assert.equal(store.useWallet().errand.refused, 'The IRS app didn’t open. Nothing was sent.');
  assert.equal(files.size, 0);
});

test('the address a build is given must be an app address and nothing more', () => {
  for (const [address, expected] of [
    ['irs://agency/', 'irs://agency/'],
    ['irs://agency/?ask=1', null],
    ['irs://agency/#back=1', null],
    ['javascript://agency/', null],
    ['irs://agency', null],
    ['https://example.com/', 'https://example.com/'],
    ['', null],
  ]) {
    process.env.EXPO_PUBLIC_IRS_APP = address;
    assert.equal(fresh().apps.agencyApp('irs'), expected, address);
  }
  process.env.EXPO_PUBLIC_IRS_APP = 'irs://agency/';
});
