// The passport chip reader, and the sample chip the prototype reads with it.
import { unhex, type Bytes } from './bytes';
import { SoftChip, type ChipPace } from './emulator';
import { mrzInformation } from './mrz';
import { readPassport, type ChipRead } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_FILES, SAMPLE_KEY } from './sample';

export type { ChipRead } from './reader';
export { masterListAnchors, MASTER_LIST } from './trust';
export { readPassport } from './reader';
export type { Transceive } from './session';

export type SampleRead = ChipRead & {
  /** How many commands the read took, and how many of them were encrypted. */
  commands: number;
  encrypted: number;
  files: number;
};

/** What the sample chip offers in EF.CardAccess: PACE, ECDH with the generic mapping and AES-128, on Brainpool P256r1. */
export const SAMPLE_PACE: ChipPace = { protocol: '0.4.0.127.0.7.2.2.4.2.2', parameterId: 13 };

/**
 * Reads the sample chip with the real reader. Nothing here is acted out: the session is opened by PACE with the
 * key from the sample photo page, each file comes back encrypted, and the signature on them is checked.
 */
export async function readSample(): Promise<SampleRead> {
  const files = Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;
  const chip = new SoftChip(files, mrzInformation(SAMPLE_KEY), undefined, { pace: SAMPLE_PACE });
  const read = await readPassport(chip.transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  return { ...read, commands: chip.commands, encrypted: chip.protectedCommands, files: 3 };
}
