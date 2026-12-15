import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Attachment, ExportAction } from './export';

export function prepare({ name, type, content }: Attachment): ExportAction {
  return {
    label: 'Share',
    async run() {
      if (!await Sharing.isAvailableAsync()) throw new Error('Sharing unavailable');
      const file = new File(Paths.cache, 'records', Date.now().toString(36), name);
      file.create({ intermediates: true });
      await file.write(content);
      await Sharing.shareAsync(file.uri, { mimeType: type, dialogTitle: name });
    },
  };
}
