import { isEarnings, TODAY, type AgencyFile, type RecordId } from './files';

export const sample = 'Concept, sample data';

function dollars(value: string) {
  return Number(value.replace(/[$,]/g, ''));
}

function money(amount: number) {
  return `$${amount.toLocaleString('en-US')}`;
}

export function historyFor(id: RecordId, file: AgencyFile) {
  if (id !== 'ssa' && id !== 'wages') return;
  const annual = id === 'ssa';
  const entries = Object.entries(file.fields).filter(([key]) => annual ? isEarnings(key) : key !== 'Name');
  const rows = entries.map(([key, value]) => ({ label: annual ? key.slice(0, 4) : key, value, amount: dollars(value) }));
  const change = rows[0].amount - rows[1].amount;
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const summary = annual
    ? `${money(Math.abs(change))} ${change < 0 ? 'less' : 'more'} in ${rows[0].label} than in ${rows[1].label}`
    : `${money(total)} in reported wages for the year`;
  return {
    heading: annual ? 'Yearly earnings' : 'Reported by employers',
    period: annual ? 'Year' : 'Quarter',
    rows, summary, maximum: Math.max(1, ...rows.map((row) => row.amount)),
  };
}

export function copyNote(file: AgencyFile) {
  return file.fields['Parent of'] ? 'No Social Security numbers or proof of custody.' : file.note;
}

function cell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function spreadsheet(id: RecordId, file: AgencyFile) {
  const history = historyFor(id, file);
  const headers = ['Notice', 'Source agency', 'Record', 'Updated at source', 'Pulled into wallet'];
  const common = [sample, file.agency, file.title, file.updated, TODAY];
  const rows = [headers];
  if (history) {
    headers.push('Name', history.period, `${file.csv} (USD)`);
    for (const { label, amount } of history.rows) rows.push([...common, file.fields.Name, label, String(amount)]);
  } else {
    const data = [...common];
    for (const [key, value] of Object.entries(file.fields)) {
      if (id === 'irs' && key === 'Mailing address') continue;
      const amount = value.startsWith('$');
      headers.push(amount ? `${key} (USD)` : key);
      data.push(amount ? String(dollars(value)) : value);
    }
    rows.push(data);
  }
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
