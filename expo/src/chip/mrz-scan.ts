import { checkDigit, type MrzKey } from './mrz';

const TO_DIGIT: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };
const TO_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B' };

const tidy = (line: string) => line.toUpperCase().replace(/[«‹＜]/g, '<').replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, '');

const digits = (field: string) => [...field].map((c) => TO_DIGIT[c] ?? c).join('');
const letters = (field: string) => [...field].map((c) => TO_LETTER[c] ?? c).join('');

export type Scanned = MrzKey & { line: string };

export function scanLine(raw: string): Scanned | null {
  const line = tidy(raw);
  if (line.length !== 44) return null;
  const birthDate = digits(line.slice(13, 19));
  const expiryDate = digits(line.slice(21, 27));
  const checks = digits(line[9] + line[19] + line[27] + line[43]);
  const optionalCheck = line[42] === '<' ? '<' : digits(line[42]);
  const nationality = letters(line.slice(10, 13));
  const sex = line[20] === '<' ? '<' : letters(line[20]);
  if (!/^\d{6}$/.test(birthDate) || !/^\d{6}$/.test(expiryDate) || !/^\d{4}$/.test(checks) || !/^[A-Z<]{3}$/.test(nationality) || !/^[MFX<]$/.test(sex)) return null;
  if (checkDigit(birthDate) !== checks[1] || checkDigit(expiryDate) !== checks[2]) return null;
  const american = nationality === 'USA';
  const number = american ? line[0] + digits(line.slice(1, 9)) : line.slice(0, 9);
  const optional = line.slice(28, 42);
  if (american && !/^[A-Z0-9]\d{8}$/.test(number)) return null;
  if (checkDigit(number) !== checks[0]) return null;
  if (optionalCheck !== checkDigit(optional) && !(optionalCheck === '<' && /^<+$/.test(optional))) return null;
  if (checkDigit(number + checks[0] + birthDate + checks[1] + expiryDate + checks[2] + optional + optionalCheck) !== checks[3]) return null;
  return { documentNumber: number.replace(/<+$/, ''), birthDate, expiryDate, line: number + checks[0] + nationality + birthDate + checks[1] + sex + expiryDate + checks[2] + optional + optionalCheck + checks[3] };
}

export function scanMrz(lines: string[]): Scanned | null {
  const cleaned = lines.map(tidy);
  const whole = cleaned.join('');
  const candidates = [...cleaned, ...(whole.length === 88 ? [whole.slice(44)] : [])];
  for (let at = 0; at + 1 < cleaned.length; at++) if (cleaned[at].length + cleaned[at + 1].length === 44) candidates.push(cleaned[at] + cleaned[at + 1]);
  const found = candidates.map(scanLine).filter((s): s is Scanned => !!s);
  const numbers = new Set(found.map((f) => `${f.documentNumber}/${f.birthDate}/${f.expiryDate}`));
  return numbers.size === 1 ? found[0] : null;
}

export function steady(needed = 3) {
  let last = '';
  let seen = 0;
  return (reading: Scanned | null): Scanned | null => {
    const key = reading ? `${reading.documentNumber}/${reading.birthDate}/${reading.expiryDate}` : '';
    if (!reading) {
      last = '';
      seen = 0;
      return null;
    }
    seen = key === last ? seen + 1 : 1;
    last = key;
    return seen >= needed ? reading : null;
  };
}
