import type { ChipRead } from '../chip/reader';

export const REPORT = 'passport-read-result.json';

export type Attested = { supported: boolean; enrolled: boolean | null; asserted: boolean | null; ms: number | null };

export type Report = {
  schema: 1;
  app: { version: string; platform: string; os: string; trial: boolean };
  lines: { source: 'camera' | 'typed' | 'emulated'; ms: number | null };
  attempts: number;
  errors: string[];
  ms: Record<string, number>;
  access: { method: string; cipher: string; mapping: string | null; agreement: string | null; group: string | null; offered: string[] } | null;
  data_groups: { read: number[]; skipped: number[] } | null;
  lds_version: string | null;
  clone_checks: { method: string; ok: boolean; scheme: string | null }[] | null;
  terminal_authentication_listed: boolean | null;
  passive: { hashes: { data_group: number; ok: boolean | null }[]; hashes_ok: boolean; signature_ok: boolean | null; signature_scheme: string | null; chain_ok: boolean; signer_in_date: boolean; revocation: string } | null;
  matches_key: boolean | null;
  in_date: boolean | null;
  attest: Attested | null;
  outcome: string | null;
};

type Taken = {
  app: Report['app'];
  lines: Report['lines'];
  attempts: number;
  errors: string[];
  ms: Record<string, number>;
  read: ChipRead | null;
  inDate: boolean | null;
  attest: Attested | null;
  outcome: string | null;
};

const PLAIN = /^[A-Za-z0-9 ,.()/_-]{1,60}$/;
const plain = (value: unknown) => (typeof value === 'string' && PLAIN.test(value) ? value : null);
const word = (value: unknown) => (typeof value === 'string' && /^[a-z_:]{1,40}$/.test(value) ? value : null);
const whole = (value: number) => Math.max(0, Math.round(value));

export function reportOf(taken: Taken): Report {
  const read = taken.read;
  const ms: Record<string, number> = {};
  for (const [name, value] of Object.entries(taken.ms)) if (word(name) && Number.isFinite(value)) ms[name] = whole(value);
  return {
    schema: 1,
    app: { version: plain(taken.app.version) ?? '', platform: plain(taken.app.platform) ?? '', os: plain(taken.app.os) ?? '', trial: taken.app.trial === true },
    lines: { source: taken.lines.source, ms: taken.lines.ms === null ? null : whole(taken.lines.ms) },
    attempts: whole(taken.attempts),
    errors: taken.errors.map(word).filter((e): e is string => !!e),
    ms,
    access: read ? { method: read.access.method, cipher: plain(read.access.cipher) ?? '', mapping: plain(read.access.mapping), agreement: plain(read.access.agreement), group: plain(read.access.group), offered: read.access.offered.map(plain).filter((o): o is string => !!o) } : null,
    data_groups: read ? { read: read.dataGroups.read.map(whole), skipped: read.dataGroups.skipped.map(whole) } : null,
    lds_version: read ? plain(read.ldsVersion) : null,
    clone_checks: read ? read.clone.checks.map((c) => ({ method: c.method, ok: c.ok === true, scheme: c.ok ? plain(c.detail) : null })) : null,
    terminal_authentication_listed: read ? read.clone.terminalAuthentication : null,
    passive: read
      ? {
          hashes: read.passive.hashes.map((h) => ({ data_group: whole(h.dataGroup), ok: h.ok })),
          hashes_ok: read.passive.hashesOk,
          signature_ok: read.passive.signatureOk,
          signature_scheme: plain(read.passive.scheme),
          chain_ok: read.passive.chainOk,
          signer_in_date: read.passive.signerValid,
          revocation: read.passive.revocation,
        }
      : null,
    matches_key: read ? read.matchesKey : null,
    in_date: taken.inDate,
    attest: taken.attest,
    outcome: word(taken.outcome),
  };
}

export const SHAPE: Record<string, string[]> = {
  '': ['schema', 'app', 'lines', 'attempts', 'errors', 'ms', 'access', 'data_groups', 'lds_version', 'clone_checks', 'terminal_authentication_listed', 'passive', 'matches_key', 'in_date', 'attest', 'outcome'],
  app: ['version', 'platform', 'os', 'trial'],
  lines: ['source', 'ms'],
  access: ['method', 'cipher', 'mapping', 'agreement', 'group', 'offered'],
  data_groups: ['read', 'skipped'],
  clone_checks: ['method', 'ok', 'scheme'],
  passive: ['hashes', 'hashes_ok', 'signature_ok', 'signature_scheme', 'chain_ok', 'signer_in_date', 'revocation'],
  'passive.hashes': ['data_group', 'ok'],
  attest: ['supported', 'enrolled', 'asserted', 'ms'],
};
