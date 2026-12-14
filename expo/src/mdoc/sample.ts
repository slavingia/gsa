// TEMPORARY stub until mdoc-verify merges. The real sampleHolder (issue #8) replaces this file.
import { encode } from '../nearby/cbor';
import type { SampleHolder } from './types';

/** An empty DeviceResponse: version 1.0, no documents, status 0. */
export const sampleHolder: SampleHolder = async () =>
  encode(
    new Map<string, unknown>([
      ['version', '1.0'],
      ['documents', []],
      ['status', 0],
    ]),
  );
