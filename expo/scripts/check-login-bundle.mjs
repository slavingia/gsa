import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MARKERS = [
  'Wallet concept',
  'Concept, sample data',
  'jordan.rivera@example.com',
  'casey.morgan@example.com',
  'correct horse battery staple',
  'sample passport',
  '/mock/inbox',
  'walletconcept',
  'login-gov-wallet-concept',
  'Jordan Rivera',
  'sample data',
  '__incomeReply',
  'notify-sw',
  'user[password]',
  '/webauthn_setup',
  'two_factor_options_form',
];

// Agencies' forms (`hostedForms`) are off in the store build, so nothing of them may be in it: not the API, the envelope or
// the form engine. A developer's build with the variable set carries them.
if (process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS !== '1') MARKERS.push('/form_submissions', 'login-notify/', 'form.v1.json', 'form-statement');

const prune = process.argv.includes('--prune');
const root = process.argv.find((arg, index) => index > 1 && !arg.startsWith('--')) ?? 'dist/login';
if (prune) {
  rmSync(join(root, 'notify-sw.js'), { force: true });
  const page = join(root, 'index.html');
  const html = readFileSync(page, 'utf8')
    .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="Login with America. Prove who you are with your passport chip or the ID in your phone’s wallet." />')
    .replace(/\s*<meta (?:property="og:|name="twitter:)[^>]*>/g, '')
    .replace('content="Wallet concept"', 'content="Login with America"')
    .replace(/<noscript>[\s\S]*?<\/noscript>/, '<noscript>This app needs JavaScript.</noscript>')
    .replace(/(<div id="boot"[^>]*>)[\s\S]*?<\/svg>/, `$1<img class="light" alt="" width="240" src="data:image/png;base64,${readFileSync('assets/marks/america-ink.png').toString('base64')}" /><img class="dark" alt="" width="240" src="data:image/png;base64,${readFileSync('assets/marks/america-white.png').toString('base64')}" />`);
  writeFileSync(page, html);
}
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(js|html|json|css)$/.test(name)) files.push(path);
  }
};
walk(root);

const found = [];
let bytes = 0;
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  bytes += text.length;
  for (const marker of MARKERS) if (text.includes(marker)) found.push(`${file}: ${marker}`);
}
if (!files.some((file) => file.endsWith('.js'))) {
  console.error(`No bundle found under ${root}`);
  process.exit(1);
}
if (found.length) {
  console.error(`Strings that must not be in the production bundle:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`${files.length} files, ${(bytes / 1e6).toFixed(2)} MB of text, none of ${MARKERS.length} strings that must not be there`);
