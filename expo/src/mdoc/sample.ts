// TEMPORARY stub until mdoc-verify merges. The real sampleHolder replaces this file.
import { Encoder } from 'cbor-x';

import type { SampleHolder } from './types';

export const sampleHolder: SampleHolder = async () => new Uint8Array(new Encoder({ useRecords: false, tagUint8Array: false }).encode({ version: '1.0', documents: [], status: 0 }));
