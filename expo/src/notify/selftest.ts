import { b64u, canonical, digest, kept, noteDigest, open, openFile, seal, sealFile, signNote, unb64u, verifyNote, type Context, type Envelope, type Jwk, type Note, type SignedNote } from './envelope';

export type Vectors = {
  keys: { recipient: Jwk; once: Jwk; signer: Jwk };
  envelope: { context: Context; salt: string; iv: string; sealed: Envelope; body: SignedNote };
  note: { canonical: string; signed: SignedNote; digest: string };
  file: { plain: string; key: string; iv: string; ct: string; sha256: string; size: number };
  digest: { of: string; sha256: string };
};

export type Checked = { name: string; ok: boolean };

const open2 = ({ kty, crv, x, y }: Jwk): Jwk => ({ kty, crv, x, y });
const flip = (value: string) => {
  const bytes = unb64u(value);
  bytes[0] ^= 1;
  return b64u(bytes);
};
const fails = (work: () => Promise<unknown>) => work().then(() => false, () => true);

export async function selfTest(v: Vectors, withKept = false): Promise<Checked[]> {
  const out: Checked[] = [];
  const check = async (name: string, work: () => Promise<boolean>) => {
    out.push({ name, ok: await work().catch(() => false) });
  };
  const signer = open2(v.keys.signer);
  const { context, sealed, body } = v.envelope;
  await check('SHA-256', async () => (await digest(v.digest.of)) === v.digest.sha256);
  await check('canonical form of a note', async () => canonical(v.note.signed.note) === v.note.canonical);
  await check('a note signed by the service verifies', () => verifyNote(v.note.signed, signer));
  await check('a changed note does not verify', async () => !(await verifyNote({ ...v.note.signed, note: { ...v.note.signed.note, at: '2026-12-16T12:00:00.001Z' } }, signer)));
  await check('digest of a signed note', async () => (await noteDigest(v.note.signed)) === v.note.digest);
  await check('an envelope sealed by the service opens to the same words', async () => canonical(await open({ envelope: sealed, context, privateKey: v.keys.recipient, agencyJwk: signer })) === canonical(body));
  await check('sealing with the same inputs gives the same bytes', async () => {
    const again = await seal({ body, context, deviceJwk: open2(v.keys.recipient), signingJwk: v.keys.signer, fixed: { once: v.keys.once, salt: unb64u(v.envelope.salt), iv: unb64u(v.envelope.iv) } });
    return again.epk === sealed.epk && again.salt === sealed.salt && again.iv === sealed.iv && again.ct === sealed.ct && canonical(await open({ envelope: again, context, privateKey: v.keys.recipient, agencyJwk: signer })) === canonical(body);
  });
  await check('a changed envelope is refused', () => fails(() => open({ envelope: { ...sealed, ct: flip(sealed.ct) }, context, privateKey: v.keys.recipient, agencyJwk: signer })));
  await check('another context is refused', () => fails(() => open({ envelope: sealed, context: { ...context, recipient: 'agency:state' }, privateKey: v.keys.recipient, agencyJwk: signer })));
  await check('another signer is refused', () => fails(() => open({ envelope: sealed, context, privateKey: v.keys.recipient, agencyJwk: open2(v.keys.recipient) })));
  await check('a note signed here verifies', async () => verifyNote(await signNote({ ...v.note.signed.note, id: 'again' } as Note, v.keys.signer), signer));
  await check('a file sealed with the same inputs gives the same bytes', async () => {
    const made = await sealFile(unb64u(v.file.plain), { key: unb64u(v.file.key), iv: unb64u(v.file.iv) });
    return b64u(made.ct) === v.file.ct && made.sha256 === v.file.sha256 && made.size === v.file.size;
  });
  await check('a sealed file opens to the same bytes', async () => b64u(await openFile({ lock: { key: v.file.key, iv: v.file.iv }, size: v.file.size, sha256: v.file.sha256 }, unb64u(v.file.ct))) === v.file.plain);
  await check('a changed file is refused', () => fails(() => openFile({ lock: { key: v.file.key, iv: v.file.iv }, size: v.file.size, sha256: v.file.sha256 }, unb64u(flip(v.file.ct)))));
  const safe = withKept ? kept() : null;
  if (safe) {
    await check('keys kept on this phone seal, open and sign', async () => {
      const made = await safe.make();
      const envelope = await seal({ body, context, deviceJwk: made.box, signingJwk: 'kept' });
      const note = await signNote(v.note.signed.note, 'kept');
      const fine = canonical(await open({ envelope, context, privateKey: 'kept', agencyJwk: made.pen })) === canonical(body) && (await verifyNote(note, made.pen)) && !(await verifyNote(note, signer));
      await safe.forget();
      return fine;
    });
    await check('forgotten keys open nothing', () => fails(() => signNote(v.note.signed.note, 'kept')));
  }
  return out;
}
