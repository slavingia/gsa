// A form that can't be signed on a phone still gets filled in here. This is the page a person prints, signs and sends.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib/cjs';

import { outline, sections, shown, workedOut, type Answers, type Form } from './types';

const ink = rgb(0.08, 0.13, 0.24);
const muted = rgb(0.3, 0.36, 0.45);
/** The standard PDF fonts hold Western letters only, and a letter they don't have would stop the page being made. */
const safe = (text: string) => text.replace(/−/g, '-').replace(/[^\x20-\x7e\u00a0-\u00ff‘’“”–—•…]/g, '?');

export async function formPDF(form: Form, answers: Answers) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safe(`${form.name} · Concept, sample data`));
  pdf.setLanguage('en-US');
  const regular = pdf.embedStandardFont(StandardFonts.Helvetica);
  const bold = pdf.embedStandardFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([612, 792]);
  let y = 740;
  const write = (text: string, size: number, font = regular, color = ink, gap = 5) => {
    const lines: string[] = [''];
    for (const word of safe(text).split(/\s+/)) {
      const next = `${lines[lines.length - 1]} ${word}`.trim();
      if (font.widthOfTextAtSize(next, size) > 500 && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    for (const line of lines) {
      if (y < 60) { page = pdf.addPage([612, 792]); y = 740; }
      page.drawText(line, { x: 56, y, size, font, color });
      y -= size * 1.35;
    }
    y -= gap;
  };
  write('Concept, sample data', 10, bold, muted);
  write(form.name, 24, bold);
  if (form.number) write(`${form.number}${form.omb ? ` · OMB number ${form.omb}` : ''}`, 11, regular, muted, 12);
  const now = workedOut(form, answers);
  for (const { title, fields } of sections(outline(form.fields, now))) {
    if (title) { y -= 8; write(title, 15, bold); }
    for (const f of fields) {
      write(f.kind === 'list' ? `${f.short} listed` : f.worded ? f.ask : f.short, 10, regular, muted, 0);
      write(shown(f, now[f.path]) || ' ', 12, bold);
    }
  }
  if (form.facts) {
    // Figures to copy, and nothing to sign: this is not a return.
    y -= 12;
    write('This is not a tax return and has not been filed. Copy the figures onto your own return. They come from rules the IRS wrote for its tax withholding estimator. The IRS has not reviewed this form.', 11);
    return pdf.save();
  }
  y -= 12;
  if (form.sign) write(form.sign, 11);
  if (y < 130) { page = pdf.addPage([612, 792]); y = 740; }
  y -= 34;
  page.drawRectangle({ x: 56, y, width: 320, height: 0.75, color: ink });
  page.drawRectangle({ x: 400, y, width: 156, height: 0.75, color: ink });
  y -= 14;
  page.drawText(form.finish === 'notary' ? 'Signature, in front of a notary' : 'Signature, in ink', { x: 56, y, size: 10, font: regular, color: muted });
  page.drawText('Date', { x: 400, y, size: 10, font: regular, color: muted });
  return pdf.save();
}
