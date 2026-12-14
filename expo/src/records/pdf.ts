import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib/cjs';

import { TODAY, type AgencyFile, type RecordId } from './files';
import { copyNote, historyFor, sample } from './statement';

const ink = rgb(0.08, 0.13, 0.24);
const muted = rgb(0.3, 0.36, 0.45);
const blue = rgb(0.04, 0.36, 0.62);
const pale = rgb(0.93, 0.96, 0.99);
const line = rgb(0.83, 0.87, 0.91);

export async function recordPDF(id: RecordId, file: AgencyFile) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${file.title} · ${file.short} · ${sample}`);
  pdf.setSubject(`${file.agency} · Updated ${file.updated}`);
  pdf.setCreator('Wallet concept');
  pdf.setLanguage('en-US');
  const regular = pdf.embedStandardFont(StandardFonts.Helvetica);
  const bold = pdf.embedStandardFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  const text = (value: string, x: number, y: number, size: number, font = regular, color = ink) =>
    page.drawText(value, { x, y, font, size, color });
  const right = (value: string, y: number, size = 15, font: PDFFont = bold, color = ink) =>
    text(value, 564 - font.widthOfTextAtSize(value, size), y, size, font, color);
  const rect = (x: number, y: number, width: number, height: number, color = line) =>
    page.drawRectangle({ x, y, width, height, color });
  const [[holderLabel, holder], ...details] = Object.entries(file.fields);
  const history = historyFor(id, file);

  rect(48, 750, 516, 5, blue);
  text('MY RECORDS', 48, 724, 11, bold, blue);
  right(sample, 724, 12, bold, blue);
  text(file.agency, 48, 672, 16, bold, blue);
  text(file.title, 48, 631, 32, bold);
  text(holderLabel === 'Name' ? holder : `${holderLabel} · ${holder}`, 48, 599, 18);

  rect(48, 572, 516, 1);
  text('UPDATED AT SOURCE', 48, 550, 10, bold, muted);
  text(file.updated, 48, 528, 15, bold);
  text('PULLED INTO WALLET', 320, 550, 10, bold, muted);
  text(TODAY, 320, 528, 15, bold);
  rect(48, 509, 516, 1);
  text(history?.heading.toUpperCase() ?? 'RECORD DETAILS', 48, 469, 11, bold, blue);
  let y = 430;
  for (const [label, value] of details) {
    const bar = history?.rows.find((row) => label.startsWith(row.label));
    text(bar?.label ?? label, 48, y, 14, regular, muted);
    if (history && bar) {
      rect(182, y + 1, 246, 9, pale);
      rect(182, y + 1, 246 * bar.amount / history.maximum, 9, blue);
    }
    right(value, y, 15, bold, label === file.highlight ? blue : ink);
    rect(48, y - 16, 516, 0.75);
    y -= 43;
    if (history && bar === history.rows.at(-1)) {
      text(history.summary, 48, y, 14, bold, blue);
      y -= 43;
    }
  }
  rect(48, 98, 516, 88, pale);
  rect(48, 98, 4, 88, blue);
  text('About this copy', 68, 161, 13, bold, blue);
  page.drawText(copyNote(file), { x: 68, y: 140, font: regular, size: 13, color: ink, lineHeight: 18, maxWidth: 476 });
  rect(48, 74, 516, 1);
  text('Sample only. This is not an official government document.', 48, 51, 11, regular, muted);
  right('1 / 1', 51, 11, regular, muted);
  return pdf.save({ useObjectStreams: false });
}
