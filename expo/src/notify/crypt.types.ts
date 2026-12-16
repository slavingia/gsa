export type Jwk = { kty: string; crv: string; x: string; y: string; d?: string };
export type Holder = Jwk | 'kept';
type Bytes = Uint8Array<ArrayBuffer>;

export type Crypt = {
  native: boolean;
  random(length: number): Bytes;
  sha256(data: Bytes): Promise<Bytes>;
  pair(kind: 'box' | 'pen'): Promise<{ privateJwk: Jwk; jwk: Jwk }>;
  agree(holder: Holder | CryptoKey, peer: Jwk): Promise<Bytes>;
  once(peer: Jwk, fixed?: Jwk): Promise<{ epk: Jwk; secret: Bytes }>;
  sign(holder: Holder, data: Bytes): Promise<Bytes>;
  verify(jwk: Jwk, signature: Bytes, data: Bytes): Promise<boolean>;
  derive(secret: Bytes, salt: Bytes, info: Bytes): Promise<Bytes>;
  lock(key: Bytes, iv: Bytes, aad: Bytes | null, plain: Bytes): Promise<Bytes>;
  unlock(key: Bytes, iv: Bytes, aad: Bytes | null, sealed: Bytes): Promise<Bytes>;
  kept: { make(): Promise<{ box: Jwk; pen: Jwk }>; forget(): Promise<void>; load(): Promise<string | null>; save(value: string | null): Promise<void> } | null;
};
