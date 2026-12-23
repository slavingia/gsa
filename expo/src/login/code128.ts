const PATTERNS = '6cc66c66649848c44c4c84c446464864462459c4dc4ce5cc4ec4e667265c64e6e467476e74c72c7267647347326d86c66365184584465884684626886286225b858e46e5d85c647677668e62e6e86e26ee75874671676876271a77a64278a53050c4b048642c4265905844d04c24344326126507ba61447a53c4bc49e5e44f44f27a47947926de6f67b657851e45e5e85e27a87a25de5ee75e7ae68469069c';
const STOP = '1100011101011';
const START_C = 105;

const bars = (value: number) => parseInt(PATTERNS.slice(value * 3, value * 3 + 3), 16).toString(2).padStart(11, '0');

export function code128c(digits: string): string | null {
  if (!/^(\d\d)+$/.test(digits)) return null;
  const values = digits.match(/\d\d/g)!.map(Number);
  const check = values.reduce((sum, value, index) => sum + value * (index + 1), START_C) % 103;
  return [START_C, ...values, check].map(bars).join('') + STOP;
}

export function runs(modules: string): { at: number; width: number }[] {
  const out: { at: number; width: number }[] = [];
  for (let at = 0; at < modules.length; at += 1) {
    if (modules[at] !== '1') continue;
    let width = 1;
    while (modules[at + width] === '1') width += 1;
    out.push({ at, width });
    at += width;
  }
  return out;
}
