import type { Files, RecordId } from './files';

export type CompareId = 'ssa' | 'usps';

export function compare(from: CompareId, files: Files) {
  const mail = from === 'usps';
  const field = mail ? 'Mailing address' : 'Name';
  const source = files[from];
  const current = source?.fields[field];
  const targets: RecordId[] = mail ? ['irs', 'va'] : ['irs', 'education'];
  const offices = targets.filter((id) => files[id]?.fields[field]);
  const different = offices.filter((id) => files[id]?.fields[field] !== current);
  return {
    from, field, current, source, offices, different,
    label: mail ? 'Addresses differ' : 'Names differ',
    title: mail ? 'Mailing addresses' : 'Names on file',
  };
}

export function difference(files: Files) {
  return [compare('ssa', files), compare('usps', files)].find((c) => c.current && c.different.length);
}
