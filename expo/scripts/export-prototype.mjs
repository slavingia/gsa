// Builds the prototype for the web: three separate Expo apps, and the page that runs them on one phone.
//   prototype/            the phone (phone/)
//   prototype/login/      Login
//   prototype/america/    America
//   prototype/irs/        the stand-in for the IRS's app
// `node scripts/export-prototype.mjs login` rebuilds one app and the phone.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const expo = new URL('../', import.meta.url);
const out = new URL('../../prototype/', import.meta.url);
const APPS = ['login', 'america', 'irs'];
const wanted = process.argv.slice(2);
const apps = wanted.length ? APPS.filter((app) => wanted.includes(app)) : APPS;

function webPaths({ document, location, history }) {
  if (location.search === '?start=income' && location.hash) {
    window.__incomeReply = location.hash;
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  const src = document.currentScript?.src;
  const base = src ? new URL('../../../../', src) : new URL('.', document.baseURI);
  if (base.origin === location.origin) {
    const mount = base.pathname.slice(0, -1);
    return [mount, mount];
  }
  if (!src) document.querySelector('base[href]')?.removeAttribute('href');
  return ['', base.href.slice(0, -1)];
}

/** Makes a build work under any folder, not only the one it was exported for. */
function portable(app) {
  const root = new URL(`${app}/`, out);
  const mount = `/gsa/prototype/${app}`;
  const html = new URL('index.html', root);
  const page = readFileSync(html, 'utf8');
  const entry = page.match(new RegExp(`src="${mount}/(_expo/static/js/web/[\\w-]+-[a-f0-9]+\\.js)"`))?.[1];
  if (!entry) throw new Error(`Expected one Expo web bundle under ${mount}/`);
  const bundle = new URL(entry, root);
  const code = readFileSync(bundle, 'utf8');
  const rebased = code.replace(new RegExp(`"${mount}(/assets/[^"]*)?"`, 'g'), (_, asset) => asset ? `(__walletAssets+${JSON.stringify(asset)})` : '__walletRoot');
  if (!rebased.includes('__walletRoot') || !rebased.includes('__walletAssets') || rebased.includes(`${mount}/assets/`)) throw new Error('Check Expo web paths');
  const source = `const [__walletRoot,__walletAssets]=(${webPaths})(window);\n${rebased}`;
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 32);
  const output = entry.replace(/[\w-]+-[a-f0-9]+\.js$/, `entry-${hash}.js`);
  writeFileSync(new URL(output, root), source);
  writeFileSync(html, page.replace(entry, output).replaceAll(`="${mount}/`, '="./'));
  if (entry !== output) unlinkSync(bundle);
}

const build = (app) => new Promise((resolve, reject) => {
  const child = spawn('npx', ['expo', 'export', '--platform', 'web', '--output-dir', fileURLToPath(new URL(`${app}/`, out))], { cwd: new URL(`${app}/`, expo), stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  child.stdout.on('data', (data) => { said += data; });
  child.stderr.on('data', (data) => { said += data; });
  child.on('close', (code) => {
    if (code) return reject(new Error(`${app} did not build\n${said}`));
    portable(app);
    console.log(`Built ${app}`);
    resolve();
  });
});

if (apps.length === APPS.length && existsSync(out)) for (const name of readdirSync(out)) rmSync(new URL(name, out), { recursive: true });
mkdirSync(out, { recursive: true });
await Promise.all(apps.map(build));

// The phone is plain files. It learns which app each start opens from the same list the apps use.
cpSync(new URL('phone/', expo), out, { recursive: true });
const list = spawnSync('npx', ['tsx', '--require', './scripts/stub-images.cjs', '-e', "const { SCENARIOS, ALIASES } = require('./src/scenarios.ts'); console.log(JSON.stringify({ starts: SCENARIOS.map(({ id, app, person, verified, title }) => ({ id, app, person, verified, title })), aliases: ALIASES }))"], { cwd: expo, encoding: 'utf8' });
if (list.status) throw new Error(list.stderr);
writeFileSync(new URL('starts.json', out), JSON.stringify(JSON.parse(list.stdout.trim().split('\n').pop()), null, 1) + '\n');
