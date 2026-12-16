import type { Picked } from './messages';

export const canDeliver = true;
export const canPick = true;

export function pick(): Promise<Picked | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('aria-label', 'File to attach');
    input.style.position = 'fixed';
    input.style.left = '-1000px';
    document.body.appendChild(input);
    const done = (picked: Picked | null) => {
      input.remove();
      resolve(picked);
    };
    input.addEventListener('cancel', () => done(null));
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      done(file ? { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) } : null);
    });
    input.click();
  });
}

export async function deliver(picked: Picked) {
  const file = new File([picked.bytes], picked.name, { type: picked.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: picked.name });
      return true;
    } catch {
      return false;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = picked.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return true;
}
