export class Reader {
  private offset = 0;

  constructor(private readonly data: Uint8Array) {}

  take(size: number) {
    const start = this.offset;
    this.offset += size;
    if (this.offset > this.data.length) throw new Error('Truncated message');
    return this.data.subarray(start, this.offset);
  }

  byte() {
    return this.take(1)[0];
  }

  prefix() {
    return this.data.subarray(0, this.offset);
  }

  rest() {
    return this.data.subarray(this.offset);
  }

  end() {
    if (this.offset !== this.data.length) throw new Error('Trailing bytes');
  }
}

export function uint32(value: number) {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) throw new Error('Invalid number');
  return Uint8Array.of(value >>> 24, value >>> 16, value >>> 8, value);
}

export function read32(reader: Reader) {
  const bytes = reader.take(4);
  return new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
}
