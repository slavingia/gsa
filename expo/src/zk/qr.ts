// Turns a question or an answer into the squares of a QR code. These codes are real: a camera reads them.
import make from 'qrcode-generator';

/** Rows of squares, true where a square is dark. The text must use only the 45 characters of base45. */
export function squares(text: string): boolean[][] {
  const code = make(0, 'L');
  code.addData(text, 'Alphanumeric');
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => code.isDark(row, column)));
}
