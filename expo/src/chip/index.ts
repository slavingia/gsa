// The passport chip reader, and the sample chip the prototype reads with it.
import { unhex, type Bytes } from './bytes';
import { SoftChip, type ChipOptions, type ChipPace } from './emulator';
import { mrzInformation } from './mrz';
import { readPassport, type ChipKey, type ChipRead, type ReadOptions } from './reader';
import { SAMPLE_ACTIVE_KEY, SAMPLE_ANCHOR, SAMPLE_CARD, SAMPLE_CHIP_KEY, SAMPLE_FILES, SAMPLE_KEY } from './sample';

export type { ChipRead, ChipKey, CloneCheck } from './reader';
export { masterListAnchors, MASTER_LIST } from './trust';
export { readPassport } from './reader';
export type { Transceive } from './session';

export type SampleRead = ChipRead & {
  /** How many commands the read took, and how many of them were encrypted. */
  commands: number;
  encrypted: number;
  files: number;
};

/** What the sample passport offers in EF.CardAccess: PACE, ECDH with the generic mapping and AES-128, on Brainpool P256r1. */
export const SAMPLE_PACE: ChipPace = { protocol: '0.4.0.127.0.7.2.2.4.2.2', parameterId: 13 };

/** What the sample card offers: the same, and the Chip Authentication mapping with AES-256, which the reader prefers. */
export const SAMPLE_CARD_PACE: ChipPace[] = [SAMPLE_PACE, { protocol: '0.4.0.127.0.7.2.2.4.6.4', parameterId: 13 }];

const bytesOf = (files: Record<number, string>) => Object.fromEntries(Object.entries(files).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;
const n = (h: string) => BigInt('0x' + h);

/** The sample passport's files and what its chip can do: PACE, Chip Authentication, and Active Authentication with ECDSA. */
export const samplePassportFiles = () => bytesOf(SAMPLE_FILES);
export const samplePassportOptions = (): ChipOptions => ({
  pace: SAMPLE_PACE,
  chipKey: { parameterId: SAMPLE_CHIP_KEY.parameterId, privateKey: n(SAMPLE_CHIP_KEY.privateKey) },
  activeKey: { kind: 'ECDSA', curve: SAMPLE_ACTIVE_KEY.curve, d: n(SAMPLE_ACTIVE_KEY.d), hash: 256 },
});

/** The sample card's files and what its chip can do: PACE only, by zone or card access number, and Active Authentication with RSA. */
export const sampleCardFiles = () => bytesOf(SAMPLE_CARD.files);
export const sampleCardOptions = (): ChipOptions => ({
  pace: SAMPLE_CARD_PACE,
  bac: false,
  can: SAMPLE_CARD.can,
  cardSecurity: unhex(SAMPLE_CARD.cardSecurity),
  chipKey: { parameterId: SAMPLE_CARD.chipKey.parameterId, privateKey: n(SAMPLE_CARD.chipKey.privateKey) },
  activeKey: { kind: 'RSA', n: n(SAMPLE_CARD.activeKey.n), d: n(SAMPLE_CARD.activeKey.d), hash: 256 },
});

async function run(chip: SoftChip, key: ChipKey, files: number, options?: ReadOptions): Promise<SampleRead> {
  const read = await readPassport(chip.transceive, key, [SAMPLE_ANCHOR], undefined, undefined, options);
  return { ...read, commands: chip.commands, encrypted: chip.protectedCommands, files };
}

/**
 * Reads the sample passport chip with the real reader. Nothing here is acted out: the session is opened by PACE
 * with the key from the sample photo page, each file comes back encrypted, the signature on them is checked, and
 * the chip proves twice over that it is not a copy.
 */
export const readSample = (options?: ReadOptions): Promise<SampleRead> => run(new SoftChip(samplePassportFiles(), mrzInformation(SAMPLE_KEY), undefined, samplePassportOptions()), SAMPLE_KEY, 8, options);

/** Reads the sample identity card the same way, opened with the card access number printed on its front. */
export const readSampleCard = (options?: ReadOptions): Promise<SampleRead> => run(new SoftChip(sampleCardFiles(), mrzInformation(SAMPLE_CARD.key), undefined, sampleCardOptions()), { can: SAMPLE_CARD.can }, 6, options);
