import type * as FileSystem from 'expo-file-system';

// The errand America was on when it opened an agency's app, kept until the answer comes back, so it
// still lands if America was closed in between. Native builds only; the browser keeps it in the tab.
// The file module loads on first use, so loading the store (and its tests in Node) leaves it out.
function file() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File, Paths }: typeof FileSystem = require('expo-file-system');
  return new File(Paths.document, 'agency-errand.json');
}

export async function keepErrand(record: string) {
  const saved = file();
  if (!saved.exists) saved.create({ intermediates: true });
  await saved.write(record);
}

/** The kept errand, once: reading it removes it. */
export function takeErrand(): string | null {
  try {
    const saved = file();
    if (!saved.exists) return null;
    const record = saved.textSync();
    saved.delete();
    return record;
  } catch {
    return null;
  }
}
