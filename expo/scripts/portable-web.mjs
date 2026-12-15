import { createHash } from 'node:crypto';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';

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

const root = new URL('../../prototype/', import.meta.url);
const html = new URL('index.html', root);
const page = readFileSync(html, 'utf8');
const entry = page.match(/src="\/gsa\/prototype\/(_expo\/static\/js\/web\/entry-[a-f0-9]+\.js)"/)?.[1];
if (!entry) throw new Error('Expected one Expo web bundle under /gsa/prototype/');
const bundle = new URL(entry, root);
const code = readFileSync(bundle, 'utf8');
const paths = /"\/gsa\/prototype(\/assets\/[^"]*)?"/g;
const replace = (literal, asset) => asset ? `(__walletAssets+${JSON.stringify(asset)})` : '__walletRoot';
const rebased = code.replace(paths, replace);
if (!rebased.includes('__walletRoot') || !rebased.includes('__walletAssets') || rebased.includes('/gsa/prototype/assets/')) throw new Error('Check Expo web paths');
const source = `const [__walletRoot,__walletAssets]=(${webPaths})(window);\n${rebased}`;
const hash = createHash('sha256').update(source).digest('hex').slice(0, 32);
const output = entry.replace(/entry-.*\.js/, `entry-${hash}.js`);
writeFileSync(new URL(output, root), source);
writeFileSync(html, page.replace(entry, output).replaceAll('="/gsa/prototype/', '="./'));
if (entry !== output) unlinkSync(bundle);
