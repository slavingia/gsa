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
    about: source && current ? about(mail, source.short, current, different.map((id) => files[id]!)) : '',
  };
}

/** A mailing address is told apart by its city. A name is short enough to give whole. */
const brief = (mail: boolean, value: string) => (mail ? value.split(',')[1]?.trim() || value : value);

/** Who has what, in a line: “USPS has Ogden. IRS and VA have Provo.” It says which records disagree, not which is right. */
function about(mail: boolean, source: string, current: string, others: { short: string; fields: Record<string, string> }[]) {
  if (!others.length) return '';
  const field = mail ? 'Mailing address' : 'Name';
  const names = others.map((file) => file.short);
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} have` : `${names[0]} has`;
  const values = new Set(others.map((file) => file.fields[field]));
  const theirs = values.size === 1 ? brief(mail, [...values][0]) : mail ? 'other addresses' : 'other names';
  return `${source} has ${brief(mail, current)}. ${who} ${theirs}.`;
}

export function difference(files: Files) {
  return [compare('ssa', files), compare('usps', files)].find((c) => c.current && c.different.length);
}
