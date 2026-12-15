import type { AgencyFile, RecordId } from './files';
import { recordPDF } from './pdf';
import { spreadsheet } from './statement';

export type Format = 'PDF' | 'CSV';
export type Attachment = {
  name: string;
  type: string;
  content: Uint8Array | string;
};

export async function attachment(id: RecordId, file: AgencyFile, format: Format): Promise<Attachment> {
  const csv = format === 'CSV' && file.csv;
  const title = csv ? file.csv : file.title;
  const stem = [file.short, title, file.updated, 'sample'].join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return csv
    ? { name: `${stem}.csv`, type: 'text/csv', content: spreadsheet(id, file) }
    : { name: `${stem}.pdf`, type: 'application/pdf', content: await recordPDF(id, file) };
}

export type ExportAction = {
  label: 'Share' | 'Download';
  run: () => Promise<void>;
  fallback?: ExportAction;
};
