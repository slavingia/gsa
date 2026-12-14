// CBOR as ISO 18013-5 writes it: byte strings untagged, maps as maps, and tag 24 for embedded CBOR.
import { Encoder, Tag } from 'cbor-x';

const coder = new Encoder({ useRecords: false, tagUint8Array: false, variableMapSize: true, mapsAsObjects: false });

export const cbor = (value: unknown): Uint8Array => new Uint8Array(coder.encode(value));

/** Decodes CBOR. Maps come back as Map, so integer keys (COSE) survive. */
export const uncbor = (bytes: Uint8Array): unknown => coder.decode(bytes);

/** #6.24(bstr .cbor value): CBOR wrapped in a byte string and tagged 24. */
export const embed = (value: unknown) => new Tag(cbor(value), 24);

/** Undoes `embed`, or decodes a plain byte string. */
export function unembed(value: unknown): unknown {
  const inner = value instanceof Tag ? value.value : value;
  if (!(inner instanceof Uint8Array)) throw new Error('Expected embedded CBOR');
  return uncbor(inner);
}

/** Reads a field of a decoded CBOR map, whichever form the decoder gave it. */
export function field(map: unknown, key: string | number): unknown {
  if (map instanceof Map) return map.get(key);
  if (map && typeof map === 'object') return (map as Record<string, unknown>)[String(key)];
  return undefined;
}
