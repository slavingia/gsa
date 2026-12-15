// Keeps the three things typed from the photo page on this phone, so a second try needs no retyping. They are the
// key to the chip and nothing more: what the chip gives back is never written here. Native builds only.
import { File, Paths } from 'expo-file-system';

export type Details = { number: string; born: string; expires: string };

const file = () => new File(Paths.document, 'chip-details.json');

export async function recall(): Promise<Details | null> {
  try {
    const saved = file();
    if (!saved.exists) return null;
    const { number, born, expires } = JSON.parse(await saved.text());
    return [number, born, expires].every((v) => typeof v === 'string') ? { number, born, expires } : null;
  } catch {
    return null;
  }
}

export async function remember(details: Details): Promise<void> {
  try {
    const saved = file();
    if (!saved.exists) saved.create({ intermediates: true });
    await saved.write(JSON.stringify(details));
  } catch {
    // Not being able to save only costs retyping.
  }
}

export function forget(): void {
  try {
    const saved = file();
    if (saved.exists) saved.delete();
  } catch {
    // Nothing to forget.
  }
}
