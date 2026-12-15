// A local "Sign in with PIV" page, to show PIN sign-in with a real PIV card or CAC on a computer with a card reader.
// It is how Login.gov's PIV/CAC sign-in works: the server asks the browser for a client certificate in the TLS
// handshake, the browser offers the card's PIV Authentication certificate, the operating system asks for the PIN in
// its own window and has the card sign the handshake. The PIN never reaches this server. The server then checks the
// certificate it was shown up to the Federal PKI with the same code the phone reader uses, and asks the issuer's OCSP
// server whether it has been revoked, as a sign-in service would.
//
//     npm run piv:signin        then open https://127.0.0.1:8443 and pick the card's certificate
//
// It listens on this computer only, keeps nothing, and logs no names. Its server certificate is made on the spot and
// is not trusted by the browser, so the browser warns once; that warning is about this page, not the card.
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TLSSocket } from 'node:tls';

import { toBinary } from '../src/chip/bytes';
import { issued, parse, readCertificate } from '../src/chip/sig';
import { pathOf } from '../src/piv/check';
import { FEDERAL_PKI } from '../src/piv/trust';
import { cardIds, organization, policies, subjectOf, validity } from '../src/piv/x509';

const PORT = 8443;
const PIV_AUTH_POLICIES: Record<string, string> = {
  '2.16.840.1.101.3.2.1.3.13': 'Federal PIV authentication',
  '2.16.840.1.101.3.2.1.3.18': 'PIV-I hardware',
  '2.16.840.1.101.3.2.1.3.40': 'Federal PIV derived credential',
};

const work = mkdtempSync(join(tmpdir(), 'piv-signin-'));
process.on('exit', () => rmSync(work, { recursive: true, force: true }));
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => process.exit(0));

// A throwaway certificate for this page itself.
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-keyout', join(work, 'key.pem'), '-out', join(work, 'cert.pem')], { stdio: 'ignore' });

const pem = (der: Uint8Array) => `-----BEGIN CERTIFICATE-----\n${Buffer.from(der).toString('base64').replace(/.{64}/g, '$&\n')}\n-----END CERTIFICATE-----\n`;

// No list of acceptable issuers is sent: with one, macOS can leave a card's certificate out of the browser's choices
// when it cannot match the issuer itself. The browser offers every certificate, and the checks below decide.

type Check = { title: string; sub: string; ok: boolean | null };

/** Asks the issuer's OCSP server about this certificate, with openssl. */
function revocation(der: Uint8Array): Check {
  const cert = new X509Certificate(Buffer.from(der));
  const url = cert.infoAccess?.match(/OCSP - URI:(\S+)/)?.[1];
  const issuer = FEDERAL_PKI.cas.find((ca) => issued(readCertificate(parse(toBinary(ca))), readCertificate(parse(toBinary(der)))));
  if (!url || !issuer) return { title: 'Not revoked', sub: 'No OCSP server named, or no issuer to ask about', ok: null };
  writeFileSync(join(work, 'user.pem'), pem(der));
  writeFileSync(join(work, 'issuer.pem'), pem(issuer));
  try {
    const out = execFileSync('openssl', ['ocsp', '-issuer', join(work, 'issuer.pem'), '-cert', join(work, 'user.pem'), '-url', url, '-noverify', '-timeout', '15'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const status = out.match(/user\.pem: (\w+)/)?.[1];
    if (status === 'good') return { title: 'Not revoked', sub: `${new URL(url).host} says the certificate is good`, ok: true };
    if (status === 'revoked') return { title: 'Not revoked', sub: `${new URL(url).host} says it was revoked`, ok: false };
    return { title: 'Not revoked', sub: `${new URL(url).host} gave no clear answer`, ok: null };
  } catch {
    return { title: 'Not revoked', sub: `${new URL(url).host} did not answer`, ok: null };
  } finally {
    rmSync(join(work, 'user.pem'), { force: true });
  }
}

function check(der: Uint8Array) {
  const node = parse(toBinary(der));
  const now = new Date();
  const { from, until } = validity(node);
  const path = pathOf(der, FEDERAL_PKI, now);
  const policy = policies(node).find((p) => p in PIV_AUTH_POLICIES);
  const name = subjectOf(node).filter(([k]) => k === 'CN').pop()?.[1] ?? 'Unnamed';
  const ids = cardIds(node);
  const checks: Check[] = [
    {
      title: 'Proved it holds the key',
      sub: policy ? 'The card signed this connection with its PIV Authentication key, which it uses only after its PIN' : 'This connection was signed with the certificate’s key',
      ok: true,
    },
    { title: 'Chains to the Federal PKI', sub: path ? path.join(' → ') : 'No path to the Federal Common Policy CA G2', ok: !!path },
    { title: 'Certificate is for PIV sign-in', sub: policy ? PIV_AUTH_POLICIES[policy] : 'It asserts no PIV authentication policy this page knows', ok: policy ? true : null },
    { title: 'Certificate in date', sub: `Until ${until.toISOString().slice(0, 10)}`, ok: from <= now && until >= now },
    revocation(der),
  ];
  return { name, organization: organization(node), card: ids.uuid ? 'Card UUID in certificate' : ids.fascn ? 'FASC-N in certificate' : '', checks, ok: checks.every((c) => c.ok !== false) && !!path };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function page(body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in with PIV</title><style>
body{margin:0;min-height:100vh;background:#1B2A4E;color:#fff;font:17px/1.45 -apple-system,system-ui,sans-serif;display:flex;justify-content:center}
main{width:min(560px,100% - 40px);padding:28px 0 48px}
.mark{display:inline-block;background:#0B1328;border-radius:99px;padding:5px 14px;font-size:14px;font-weight:600}
h1{font-size:34px;line-height:1.1;margin:22px 0 8px}p{color:#D6DEEC;margin:0 0 18px}
.sheet{background:#fff;color:#16213A;border-radius:18px;overflow:hidden;margin:10px 0 18px}
.row{display:flex;gap:12px;align-items:center;padding:13px 16px;border-top:1px solid #E5E9F0}.row:first-child{border-top:0}
.row div{flex:1}.row b{display:block;font-weight:600}.row span{color:#5B6578;font-size:14.5px}
.yes{color:#1E7A46;font-weight:600}.no{color:#B3261E;font-weight:600}.na{color:#5B6578;font-weight:600}
h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#C5D0E4;margin:22px 0 6px}
a.button{display:block;text-align:center;background:#1F6FD1;color:#fff;border-radius:99px;padding:14px;font-weight:600;text-decoration:none}
</style></head><body><main><span class="mark">Local demo, real card, nothing kept</span>${body}</main></body></html>`;
}

const server = createServer(
  {
    key: readFileSync(join(work, 'key.pem')),
    cert: readFileSync(join(work, 'cert.pem')),
    requestCert: true,
    rejectUnauthorized: false,
    // Smart cards sign with RSA PKCS #1 v1.5 more reliably than with the PSS that TLS 1.3 requires.
    maxVersion: 'TLSv1.2',
  },
  (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const peer = (req.socket as TLSSocket).getPeerCertificate();
    if (!peer || !peer.raw) {
      res.end(
        page(`<h1>Sign in with PIV</h1><p>No card certificate was offered. Put the card in the reader, then reload and pick <b>Certificate For PIV Authentication</b>. Your computer will ask for the card's PIN in its own window.</p><a class="button" href="/">Try again</a>`),
      );
      return;
    }
    const r = check(new Uint8Array(peer.raw));
    console.log(`A card signed in: ${r.ok ? 'every check passed' : 'a check failed'}.`);
    const rows = r.checks
      .map((c) => `<div class="row"><div><b>${esc(c.title)}</b><span>${esc(c.sub)}</span></div><span class="${c.ok === true ? 'yes' : c.ok === false ? 'no' : 'na'}">${c.ok === true ? 'Yes' : c.ok === false ? 'No' : 'Not checked'}</span></div>`)
      .join('');
    res.end(
      page(
        `<h1>${r.ok ? 'Signed in' : 'Not signed in'}</h1><p>${r.ok ? 'With a federal ID card and its PIN, checked the way a sign-in service would.' : 'A check failed, so a sign-in service would turn this card away.'}</p>
<h2>From the certificate</h2><div class="sheet"><div class="row"><div><b>${esc(r.name)}</b><span>Name</span></div></div><div class="row"><div><b>${esc(r.organization)}</b><span>Issued by</span></div></div></div>
<h2>Checks</h2><div class="sheet">${rows}</div>
<p>Close this tab to forget it. To sign in again, quit the browser first: it remembers the card for this page until then.</p>`,
      ),
    );
  },
);

server.listen(PORT, '127.0.0.1', () => console.log(`Open https://127.0.0.1:${PORT} and pick the card's PIV Authentication certificate. Ctrl-C to stop.`));
