// SecurityInfos (ICAO Doc 9303, Part 11, section 9.2): the list a chip publishes, in EF.CardAccess, EF.DG14 and
// EF.CardSecurity, of the protocols it speaks and the public keys and domain parameters that go with them.
import forge from 'node-forge';

import { fromBinary, readLength, toBinary, type Bytes } from './bytes';
import { big } from './ec';
import { curveGroup, dhGroup, fixed, GroupError, standardGroup, STANDARD_PARAMETERS, type Group } from './group';
import { bin, curveOf, kids, oid, parse, type Node } from './sig';

const { asn1 } = forge;
const BSI = '0.4.0.127.0.7';
export const OID = {
  pace: `${BSI}.2.2.4`,
  chipAuthentication: `${BSI}.2.2.3`,
  chipAuthenticationKey: `${BSI}.2.2.1`,
  terminalAuthentication: `${BSI}.2.2.2`,
  activeAuthentication: '2.23.136.1.1.5',
  standardizedParameters: `${BSI}.1.2`,
  ecPublicKey: '1.2.840.10045.2.1',
  dhPublicNumber: '1.2.840.10046.2.1',
};

const int = (n: Node) => big(fromBinary(bin(n)));
const isInt = (n?: Node) => !!n && n.tagClass === asn1.Class.UNIVERSAL && n.type === asn1.Type.INTEGER;

/** The group an AlgorithmIdentifier names: standardized parameters by id, a curve by name or spelled out, or a DH group. */
export function groupOfAlgorithm(algorithm: Node): Group {
  const [type, params] = kids(algorithm);
  const id = oid(type);
  if (id === OID.standardizedParameters) return standardGroup(Number(int(params)));
  if (id === OID.ecPublicKey) {
    const named = params.type === asn1.Type.OID ? Object.values(STANDARD_PARAMETERS).find((p) => p.oid === oid(params))?.name : undefined;
    try {
      return curveGroup(curveOf(params), named ?? 'a curve spelled out by the chip');
    } catch (e) {
      throw new GroupError(e instanceof Error ? e.message : 'Unreadable curve');
    }
  }
  if (id === OID.dhPublicNumber) {
    const [p, g, q] = kids(params).map(int);
    return dhGroup(p, g, q, `${p.toString(2).length}-bit MODP spelled out by the chip`);
  }
  throw new GroupError(`Key agreement parameters ${id} are not supported`);
}

/** The group and the public value in a SubjectPublicKeyInfo for key agreement. */
export function agreementKey(spki: Node): { group: Group; publicKey: Bytes } {
  const [algorithm, key] = kids(spki);
  const group = groupOfAlgorithm(algorithm);
  const bits = fromBinary(bin(key).slice(1));
  if (group.kind === 'ECDH') return { group, publicKey: bits };
  return { group, publicKey: fixed(int(parse(toBinary(bits))), group.size) };
}

export type PaceInfo = { protocol: string; version: number; parameterId: number | null };
export type PaceDomainParameters = { protocol: string; parameterId: number | null; algorithm: Node };
export type ChipAuthenticationInfo = { protocol: string; version: number; keyId: number | null };
export type ChipAuthenticationKey = { protocol: string; keyId: number | null; spki: Node };
export type ActiveAuthenticationInfo = { version: number; signatureAlgorithm: string };

export type SecurityInfos = {
  pace: PaceInfo[];
  paceParameters: PaceDomainParameters[];
  chipAuthentication: ChipAuthenticationInfo[];
  chipAuthenticationKeys: ChipAuthenticationKey[];
  activeAuthentication: ActiveAuthenticationInfo[];
  /** True if the chip lists Terminal Authentication, which this reader cannot do. */
  terminalAuthentication: boolean;
  /** Object identifiers this reader does not know. */
  other: string[];
};

/** Sorts a SET OF SecurityInfo into its kinds. Unknown kinds are kept by name only, as the standard asks. */
export function parseSecurityInfos(set: Node): SecurityInfos {
  const out: SecurityInfos = { pace: [], paceParameters: [], chipAuthentication: [], chipAuthenticationKeys: [], activeAuthentication: [], terminalAuthentication: false, other: [] };
  for (const info of kids(set)) {
    const [type, required, optional] = kids(info);
    const protocol = oid(type);
    const arcs = protocol.split('.').length;
    const optionalInt = isInt(optional) ? Number(int(optional)) : null;
    if (protocol.startsWith(`${OID.pace}.`)) {
      if (isInt(required)) out.pace.push({ protocol, version: Number(int(required)), parameterId: optionalInt });
      else out.paceParameters.push({ protocol, parameterId: optionalInt, algorithm: required });
    } else if (protocol.startsWith(`${OID.chipAuthentication}.`) && arcs === 11) out.chipAuthentication.push({ protocol, version: Number(int(required)), keyId: optionalInt });
    else if (protocol.startsWith(`${OID.chipAuthenticationKey}.`)) out.chipAuthenticationKeys.push({ protocol, keyId: optionalInt, spki: required });
    else if (protocol === OID.activeAuthentication) out.activeAuthentication.push({ version: Number(int(required)), signatureAlgorithm: oid(optional) });
    else if (protocol.startsWith(OID.terminalAuthentication)) out.terminalAuthentication = true;
    else out.other.push(protocol);
  }
  return out;
}

/** The SecurityInfos in a file that is just the SET, as EF.CardAccess is. Bytes after the SET are ignored. */
export function securityInfosOf(file: Bytes): SecurityInfos {
  const { length, start } = readLength(file, 1);
  return parseSecurityInfos(parse(toBinary(file.subarray(0, start + length))));
}
