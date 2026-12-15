export const namespace = 'org.iso.18013.5.1';
export const docType = `${namespace}.mDL`;
export const requested = {
  given_name: 'Given name',
  family_name: 'Family name',
  birth_date: 'Birth date',
  document_number: 'ID number',
  expiry_date: 'Expiration',
};
export const withheld = {
  portrait: 'Photo',
  resident_address: 'Home address',
  driving_privileges: 'Driving privileges',
  sex: 'Sex',
  height: 'Height',
  eye_colour: 'Eye color',
  age_over_21: 'Age over 21',
};
export const elements = Object.keys(requested) as (keyof typeof requested)[];
export const dcql = {
  credentials: [{
    id: 'license',
    format: 'mso_mdoc',
    meta: { doctype_value: docType },
    claims: elements.map((key) => ({
      path: [namespace, key],
      intent_to_retain: key === 'given_name' || key === 'family_name' || key === 'birth_date',
    })),
  }],
};

export type Shape = { namespace: string; docType: string; elements: readonly string[]; expires?: string };
export const license: Shape = { namespace, docType, elements, expires: 'expiry_date' };

export type Sample<K extends string = keyof typeof requested> = {
  fields: Record<K, string>;
  salts: string[];
  device: { x: string; y: string };
  signed: string;
  validUntil: string;
};
export type SignedSample<K extends string = keyof typeof requested> = Sample<K> & { signature: string };
type Bytes = Uint8Array<ArrayBuffer>;
const bytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const join = (...parts: Bytes[]) => {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.byteLength;
  }
  return result;
};
const head = (major: number, n: number) => {
  if (!Number.isSafeInteger(n) || n < 0 || n > 65535) throw new RangeError('Outside the sample CBOR subset');
  if (n < 24) return Uint8Array.of(major * 32 + n);
  if (n < 256) return Uint8Array.of(major * 32 + 24, n);
  return Uint8Array.of(major * 32 + 25, n >> 8, n);
};
const uint = (n: number) => n >= 0 ? head(0, n) : head(1, -1 - n);
const binary = (value: Bytes) => join(head(2, value.length), value);
const text = (value: string) => {
  const data = new TextEncoder().encode(value);
  return join(head(3, data.length), data);
};
const tag = (n: number, value: Bytes) => join(head(6, n), value);
const encoded = (value: Bytes) => tag(24, binary(value));
const map = (...entries: [string | number, Bytes][]) =>
  join(head(5, entries.length), ...entries.flatMap(([key, value]) => [typeof key === 'number' ? uint(key) : text(key), value]));

export async function signatureInput(sample: Sample<string>, shape: Shape = license) {
  const { fields, salts, device, signed, validUntil } = sample;
  const digests = await Promise.all(shape.elements.map(async (key, id): Promise<[number, Bytes]> => {
    const value = key.endsWith('_date') ? tag(1004, text(fields[key])) : text(fields[key]);
    const item = encoded(map(
      ['digestID', uint(id)], ['random', binary(bytes(salts[id]))],
      ['elementIdentifier', text(key)], ['elementValue', value],
    ));
    return [id, binary(new Uint8Array(await crypto.subtle.digest('SHA-256', item)))];
  }));
  const publicKey = map([1, uint(2)], [-1, uint(1)], [-2, binary(bytes(device.x))], [-3, binary(bytes(device.y))]);
  const mso = encoded(map(
    ['version', text('1.0')], ['digestAlgorithm', text('SHA-256')],
    ['valueDigests', map([shape.namespace, map(...digests)])],
    ['deviceKeyInfo', map(['deviceKey', publicKey])],
    ['docType', text(shape.docType)],
    ['validityInfo', map(['signed', tag(0, text(signed))], ['validFrom', tag(0, text(signed))], ['validUntil', tag(0, text(validUntil))])],
  ));
  return join(head(4, 4), text('Signature1'), binary(map([1, uint(-7)])), binary(new Uint8Array()), binary(mso));
}

export async function checkSample(sample: SignedSample<string>, testKey: JsonWebKey, when: string, shape: Shape = license) {
  if (!globalThis.crypto?.subtle) return 'unavailable';
  try {
    const { fields, salts, signed, validUntil, signature } = sample;
    const { elements, expires } = shape;
    if (Object.keys(fields).length !== elements.length || salts.length !== elements.length) return 'invalid';
    if (!elements.every((key) => typeof fields[key] === 'string' && fields[key])) return 'invalid';
    const date = Date.parse(when);
    if (!(Date.parse(signed) <= date && date < Date.parse(validUntil) && (!expires || when.slice(0, 10) <= fields[expires]))) return 'invalid';
    const key = await crypto.subtle.importKey('jwk', testKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(signature), await signatureInput(sample, shape));
    return ok ? 'verified' : 'invalid';
  } catch {
    return 'invalid';
  }
}
