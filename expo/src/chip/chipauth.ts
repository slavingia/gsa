// Chip Authentication (ICAO Doc 9303, Part 11, section 6.2). The chip holds a private key it never gives up, and
// publishes the public half in data group 14, which the issuing country signed. The reader agrees fresh session
// keys with that key. A copy of the chip's files does not have the private key, so it cannot follow onto the new
// keys, and the next protected command fails.
import forge from 'node-forge';

import { concat, fromBinary, readLength, tlv, type Bytes } from './bytes';
import { CIPHERS, type CipherName } from './crypto';
import { privateKey, type Group } from './group';
import { agreementKey, OID, type SecurityInfos } from './secinfo';
import { ChipError, exchange, type Session, type Transceive } from './session';

const SUITE: Record<string, CipherName> = { 1: '3DES', 2: 'AES-128', 3: 'AES-192', 4: 'AES-256' };
const FAMILY: Record<string, 'DH' | 'ECDH'> = { 1: 'DH', 2: 'ECDH' };

export type ChipAuthenticationChoice = { protocol: string; cipher: CipherName; keyId: number | null; group: Group; publicKey: Bytes };

/**
 * The strongest Chip Authentication a chip's data group 14 offers. A key with no ChipAuthenticationInfo beside it
 * is the older form, which is always 3DES.
 */
export function chooseChipAuthentication(infos: SecurityInfos): ChipAuthenticationChoice | null {
  const choices: ChipAuthenticationChoice[] = [];
  for (const key of infos.chipAuthenticationKeys) {
    let agreed: { group: Group; publicKey: Bytes };
    try {
      agreed = agreementKey(key.spki);
    } catch {
      continue;
    }
    const family = agreed.group.kind === 'DH' ? 1 : 2;
    const named = infos.chipAuthentication.filter((i) => i.version === 1 && i.protocol.startsWith(`${OID.chipAuthentication}.${family}.`) && (i.keyId === key.keyId || infos.chipAuthenticationKeys.length === 1));
    const protocols = named.length ? named.map((i) => i.protocol) : [`${OID.chipAuthentication}.${family}.1`];
    for (const protocol of protocols) {
      const [familyArc, suite] = protocol.split('.').slice(-2);
      if (SUITE[suite] && FAMILY[familyArc] === agreed.group.kind) choices.push({ protocol, cipher: SUITE[suite], keyId: key.keyId, ...agreed });
    }
  }
  const strength = (c: ChipAuthenticationChoice) => Math.min(CIPHERS[c.cipher].bits, c.group.bits) * 1000 + CIPHERS[c.cipher].bits;
  return choices.sort((one, two) => strength(two) - strength(one))[0] ?? null;
}

/**
 * Runs Chip Authentication over the session and returns the session that replaces it. The proof is in what
 * follows: the caller must send a protected command on the new session, and only the real chip can answer it.
 */
export async function chipAuthenticate(send: Transceive, session: Session, choice: ChipAuthenticationChoice, random: (n: number) => Bytes): Promise<Session> {
  const cipher = CIPHERS[choice.cipher];
  const key = privateKey(choice.group, random);
  const mine = choice.group.power(choice.group.generator, key);
  const keyRef = choice.keyId === null ? new Uint8Array(0) : tlv(0x84, Uint8Array.of(choice.keyId));
  if (choice.cipher === '3DES') {
    await exchange(send, session, Uint8Array.of(0x00, 0x22, 0x41, 0xa6), concat(tlv(0x91, mine), keyRef), undefined, 'Chip Authentication');
  } else {
    const oidBytes = fromBinary(forge.asn1.oidToDer(choice.protocol).getBytes());
    await exchange(send, session, Uint8Array.of(0x00, 0x22, 0x41, 0xa4), concat(tlv(0x80, oidBytes), keyRef), undefined, 'Starting Chip Authentication');
    const answer = await exchange(send, session, Uint8Array.of(0x00, 0x86, 0x00, 0x00), tlv(0x7c, tlv(0x80, mine)), 0, 'Chip Authentication');
    if (answer.length && (answer[0] !== 0x7c || readLength(answer, 1).length !== 0)) throw new ChipError('Chip Authentication: the chip’s answer is not the empty object expected');
  }
  const secret = choice.group.secret(choice.group.power(choice.publicKey, key));
  return { ksEnc: cipher.derive(secret, 1), ksMac: cipher.derive(secret, 2), ssc: new Uint8Array(cipher.block), aes: cipher.aes };
}
