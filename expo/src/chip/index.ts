// The passport chip reader, and the sample chip the prototype reads with it.
import { unhex, type Bytes } from './bytes';
import { SoftChip } from './emulator';
import { mrzInformation } from './mrz';
import { readPassport, type ChipRead } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_FILES, SAMPLE_KEY } from './sample';

export type { ChipRead } from './reader';
export { readPassport } from './reader';
export type { Transceive } from './session';

export type SampleRead = ChipRead & {
  /** How many commands the read took, and how many of them were encrypted. */
  commands: number;
  encrypted: number;
  files: number;
};

/**
 * Reads the sample chip with the real reader. Nothing here is acted out: the session is opened with the key
 * from the sample photo page, each file comes back encrypted, and the signature on them is checked.
 */
export async function readSample(): Promise<SampleRead> {
  const files = Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;
  const chip = new SoftChip(files, mrzInformation(SAMPLE_KEY));
  const read = await readPassport(chip.transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  return { ...read, commands: chip.commands, encrypted: chip.protectedCommands, files: 3 };
}
