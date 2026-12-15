// The browser build has no camera scanning here: the screen reads a sample barcode instead, as the passport chip
// screen reads the sample chip.

export const hasCamera = false;

export function useCamera(): { allowed: boolean | null; ask: () => Promise<boolean> } {
  return { allowed: false, ask: async () => false };
}

export function Scanner(_props: { onRead: (text: string) => void }) {
  return null;
}
