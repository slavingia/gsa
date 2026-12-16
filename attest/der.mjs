export function read(bytes, at = 0) {
  const b = Buffer.from(bytes);
  if (at + 2 > b.length) throw new Error('Truncated DER');
  const first = b[at];
  let cursor = at + 1;
  let number = first & 0x1f;
  if (number === 0x1f) {
    number = 0;
    let more;
    do {
      if (cursor >= b.length) throw new Error('Truncated DER');
      more = b[cursor++];
      number = number * 128 + (more & 0x7f);
    } while (more & 0x80);
  }
  let length = b[cursor++];
  if (length & 0x80) {
    const count = length & 0x7f;
    if (count === 0 || count > 4 || cursor + count > b.length) throw new Error('Unsupported DER length');
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + b[cursor++];
  }
  if (cursor + length > b.length) throw new Error('Truncated DER');
  return { cls: first >> 6, constructed: (first & 0x20) !== 0, number, value: b.subarray(cursor, cursor + length), raw: b.subarray(at, cursor + length), end: cursor + length };
}

export function children(node) {
  const out = [];
  let at = 0;
  while (at < node.value.length) {
    const child = read(node.value, at);
    out.push(child);
    at = child.end;
  }
  return out;
}

export function oid(node) {
  const parts = [Math.floor(node.value[0] / 40), node.value[0] % 40];
  let n = 0;
  for (const byte of node.value.subarray(1)) {
    n = n * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) {
      parts.push(n);
      n = 0;
    }
  }
  return parts.join('.');
}

export const integer = (node) => node.value.reduce((n, byte) => n * 256 + byte, 0);

export const tagged = (list, number) => list.find((n) => n.cls === 2 && n.number === number) ?? null;

export function extension(certificateDer, wanted) {
  const [tbs] = children(read(certificateDer));
  const block = children(tbs).find((n) => n.cls === 2 && n.number === 3);
  if (!block) return null;
  for (const entry of children(children(block)[0])) {
    const parts = children(entry);
    if (oid(parts[0]) === wanted) return parts[parts.length - 1].value;
  }
  return null;
}
