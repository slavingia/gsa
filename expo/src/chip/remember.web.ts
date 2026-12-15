// A browser cannot reach a real chip, so it is never given real details to keep.
export type Details = { number: string; born: string; expires: string };

export async function recall(): Promise<Details | null> {
  return null;
}

export async function remember(_details: Details): Promise<void> {}

export function forget(): void {}
