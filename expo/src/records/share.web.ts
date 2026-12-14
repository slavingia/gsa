import type { Attachment, ExportAction } from './export';

export function prepare({ name, type, content }: Attachment): ExportAction {
  const part = typeof content === 'string' ? content : content.slice();
  const file = typeof File === 'function' ? new File([part], name, { type }) : new Blob([part], { type });
  const download: ExportAction = {
    label: 'Download',
    async run() {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = name;
      document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
    },
  };
  if (typeof File === 'function' && file instanceof File && typeof navigator.share === 'function') {
    const files = [file];
    try {
      if (navigator.canShare?.({ files })) {
        return { label: 'Share', run: () => navigator.share({ files }), fallback: download };
      }
    } catch {
      return download;
    }
  }
  return download;
}
