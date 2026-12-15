// Writes src/chip/fixtures.ts: security objects for the sample chip's files, signed by OpenSSL in each scheme
// the reader checks. The reader did not make these, so reading them is an independent check on it.
//
//     npm run fixtures
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import forge from 'node-forge';

import { hex, tlv, toBinary, unhex } from '../src/chip/bytes';
import { SAMPLE_FILES } from '../src/chip/sample';

const { asn1 } = forge;
const U = asn1.Class.UNIVERSAL;
const T = asn1.Type;
const seq = (...v: forge.asn1.Asn1[]) => asn1.create(U, T.SEQUENCE, true, v);
const HASH = { sha1: '1.3.14.3.2.26', sha224: '2.16.840.1.101.3.4.2.4', sha256: '2.16.840.1.101.3.4.2.1', sha384: '2.16.840.1.101.3.4.2.2', sha512: '2.16.840.1.101.3.4.2.3' } as const;
type Key = string[];
const rsa = (bits: number): Key => ['-algorithm', 'RSA', '-pkeyopt', `rsa_keygen_bits:${bits}`];
const ec = (curve: string, explicit = false): Key => ['-algorithm', 'EC', '-pkeyopt', `ec_paramgen_curve:${curve}`, ...(explicit ? ['-pkeyopt', 'ec_param_enc:explicit'] : [])];
const PSS = ['-keyopt', 'rsa_padding_mode:pss', '-keyopt', 'rsa_pss_saltlen:32'];
const PSS_LONG = ['-keyopt', 'rsa_padding_mode:pss', '-keyopt', 'rsa_pss_saltlen:digest'];
const CERT_PSS = ['-sigopt', 'rsa_padding_mode:pss', '-sigopt', 'rsa_pss_saltlen:32'];

const VARIANTS: { name: string; csca: Key; ds: Key; md: keyof typeof HASH; cms?: string[]; certOpts?: string[]; noAttrs?: boolean; lds?: string; revoke?: boolean }[] = [
  { name: 'RSA, PKCS #1 v1.5, SHA-256', csca: rsa(3072), ds: rsa(2048), md: 'sha256' },
  { name: 'RSA, PKCS #1 v1.5, SHA-1', csca: rsa(2048), ds: rsa(2048), md: 'sha1' },
  { name: 'RSA-PSS, SHA-256', csca: rsa(3072), ds: rsa(2048), md: 'sha256', cms: PSS, certOpts: CERT_PSS },
  { name: 'ECDSA, P-256, SHA-256', csca: ec('P-384'), ds: ec('P-256'), md: 'sha256' },
  { name: 'ECDSA, P-384, SHA-384', csca: ec('P-384'), ds: ec('P-384'), md: 'sha384' },
  { name: 'ECDSA, P-521, SHA-512', csca: ec('P-521'), ds: ec('P-521'), md: 'sha512' },
  { name: 'ECDSA, brainpoolP256r1, SHA-256', csca: ec('brainpoolP384r1'), ds: ec('brainpoolP256r1'), md: 'sha256' },
  { name: 'ECDSA, brainpoolP384r1 with the curve spelled out, SHA-384', csca: ec('brainpoolP384r1', true), ds: ec('brainpoolP384r1', true), md: 'sha384' },
  { name: 'ECDSA, P-256 with the curve spelled out, SHA-256', csca: ec('P-256', true), ds: ec('P-256', true), md: 'sha256' },
  { name: 'ECDSA signer under an RSA country certificate', csca: rsa(3072), ds: ec('brainpoolP256r1'), md: 'sha256' },
  { name: 'RSA, PKCS #1 v1.5, SHA-256, no signed attributes', csca: rsa(2048), ds: rsa(2048), md: 'sha256', noAttrs: true },
  { name: 'RSA, PKCS #1 v1.5, SHA-224', csca: rsa(2048), ds: rsa(2048), md: 'sha224' },
  { name: 'RSA, PKCS #1 v1.5, SHA-384', csca: rsa(3072), ds: rsa(3072), md: 'sha384' },
  { name: 'RSA, PKCS #1 v1.5, SHA-512', csca: rsa(4096), ds: rsa(4096), md: 'sha512' },
  { name: 'RSA-PSS, SHA-1', csca: rsa(2048), ds: rsa(2048), md: 'sha1', cms: PSS_LONG },
  { name: 'RSA-PSS, SHA-384', csca: rsa(3072), ds: rsa(3072), md: 'sha384', cms: PSS_LONG, certOpts: CERT_PSS },
  { name: 'RSA-PSS, SHA-512', csca: rsa(4096), ds: rsa(4096), md: 'sha512', cms: PSS_LONG, certOpts: CERT_PSS },
  { name: 'ECDSA, P-224, SHA-224', csca: ec('P-256'), ds: ec('P-224'), md: 'sha224' },
  { name: 'ECDSA, P-256, SHA-1', csca: ec('P-256'), ds: ec('P-256'), md: 'sha1' },
  { name: 'ECDSA, brainpoolP224r1, SHA-224', csca: ec('brainpoolP256r1'), ds: ec('brainpoolP224r1'), md: 'sha224' },
  { name: 'ECDSA, brainpoolP320r1 with the curve spelled out, SHA-384', csca: ec('brainpoolP320r1', true), ds: ec('brainpoolP320r1', true), md: 'sha384' },
  { name: 'ECDSA, brainpoolP512r1, SHA-512', csca: ec('brainpoolP512r1'), ds: ec('brainpoolP512r1'), md: 'sha512' },
  { name: 'Logical data structure 1.8, declared in the security object', csca: rsa(2048), ds: rsa(2048), md: 'sha256', lds: '0108' },
  { name: 'A signer the country has since revoked', csca: rsa(2048), ds: rsa(2048), md: 'sha256', revoke: true },
];

const dir = mkdtempSync(join(tmpdir(), 'chip-'));
const at = (f: string) => join(dir, f);
const ssl = (...args: string[]) => execFileSync('openssl', args, { stdio: ['ignore', 'pipe', 'pipe'] });
writeFileSync(at('ds.ext'), 'basicConstraints=critical,CA:FALSE\n');
const dg1 = unhex(SAMPLE_FILES[0x0101]);
const dg2 = unhex(SAMPLE_FILES[0x0102]);

const fixtures = VARIANTS.map((v) => {
  const hashOid = HASH[v.md];
  const printable = (t: string) => asn1.create(U, T.PRINTABLESTRING, false, t);
  const entry = (n: number, file: Uint8Array) => seq(asn1.create(U, T.INTEGER, false, String.fromCharCode(n)), asn1.create(U, T.OCTETSTRING, false, createHash(v.md).update(file).digest('binary')));
  const lds = asn1.toDer(seq(asn1.create(U, T.INTEGER, false, v.lds ? '\x01' : '\0'), seq(asn1.create(U, T.OID, false, asn1.oidToDer(hashOid).getBytes()), asn1.create(U, T.NULL, false, '')), seq(entry(1, dg1), entry(2, dg2)), ...(v.lds ? [seq(printable(v.lds), printable('150000'))] : []))).getBytes();
  writeFileSync(at('lds.der'), Buffer.from(lds, 'binary'));
  ssl('genpkey', ...v.csca, '-out', at('csca.key'));
  ssl('req', '-new', '-x509', '-key', at('csca.key'), `-${v.md === 'sha1' ? 'sha256' : v.md}`, ...(v.certOpts ?? []), '-days', '7300', '-subj', '/C=ZZ/O=Design concept, sample data/CN=Sample Country Signing CA', '-out', at('csca.pem'));
  ssl('genpkey', ...v.ds, '-out', at('ds.key'));
  ssl('req', '-new', '-key', at('ds.key'), '-subj', '/C=ZZ/O=Design concept, sample data/CN=Sample Document Signer', '-out', at('ds.csr'));
  ssl('x509', '-req', '-in', at('ds.csr'), '-CA', at('csca.pem'), '-CAkey', at('csca.key'), '-CAcreateserial', `-${v.md === 'sha1' ? 'sha256' : v.md}`, ...(v.certOpts ?? []), '-days', '3650', '-extfile', at('ds.ext'), '-out', at('ds.pem'));
  ssl('cms', '-sign', '-binary', '-nodetach', '-nosmimecap', '-in', at('lds.der'), '-econtent_type', '2.23.136.1.1.1', '-signer', at('ds.pem'), '-inkey', at('ds.key'), '-md', v.md, ...(v.cms ?? []), ...(v.noAttrs ? ['-noattr'] : []), '-outform', 'DER', '-out', at('sod.der'));
  const crl = (revoked: boolean) => {
    writeFileSync(at('index.txt'), '');
    writeFileSync(at('crlnumber'), '01\n');
    writeFileSync(at('ca.cnf'), `[ca]\ndefault_ca=c\n[c]\ndatabase=${at('index.txt')}\ncrlnumber=${at('crlnumber')}\ndefault_md=sha256\ndefault_crl_days=36500\n`);
    if (revoked) ssl('ca', '-config', at('ca.cnf'), '-cert', at('csca.pem'), '-keyfile', at('csca.key'), '-revoke', at('ds.pem'));
    ssl('ca', '-config', at('ca.cnf'), '-cert', at('csca.pem'), '-keyfile', at('csca.key'), '-gencrl', '-out', at('crl.pem'));
    return hex(ssl('crl', '-in', at('crl.pem'), '-outform', 'DER'));
  };
  return { name: v.name, sod: hex(tlv(0x77, readFileSync(at('sod.der')))), anchor: readFileSync(at('csca.pem'), 'utf8').trim(), ...(v.lds ? { lds: '1.8' } : {}), ...(v.revoke ? { cleanCrl: crl(false), revokedCrl: crl(true) } : {}) };
});

const out = `// Generated by scripts/make_fixtures.ts (npm run fixtures) with OpenSSL. Do not edit by hand. Used only by tests.
// Each is a security object for the sample chip's files, with the sample country certificate that vouches for it.
export const FIXTURES: { name: string; sod: string; anchor: string; lds?: string; cleanCrl?: string; revokedCrl?: string }[] = ${JSON.stringify(fixtures, null, 2)};
`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'chip', 'fixtures.ts'), out);
console.log(fixtures.map((f) => `${f.name}: ${f.sod.length / 2} bytes`).join('\n'));
