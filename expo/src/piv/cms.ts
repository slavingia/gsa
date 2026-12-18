import forge from 'node-forge';

import { toBinary, type Bytes } from '../chip/bytes';
import { bin, der, digest, kids, oid, parse, readCertificate, verifySignature, type Node } from '../chip/sig';

const { asn1 } = forge;
const CTX = asn1.Class.CONTEXT_SPECIFIC;
const SIGNED_DATA = '1.2.840.113549.1.7.2';
const MESSAGE_DIGEST = '1.2.840.113549.1.9.4';
const CONTENT_TYPE = '1.2.840.113549.1.9.3';

export type Detached = { contentType: string; signer: Node; signatureOk: boolean };

const serialOf = (cert: Node) => {
  const tbs = kids(kids(cert)[0]);
  return der(tbs[tbs[0].tagClass === CTX ? 1 : 0]);
};

export function verifyDetached(cms: Bytes, content: Bytes): Detached {
  const info = parse(toBinary(cms));
  if (oid(kids(info)[0]) !== SIGNED_DATA) throw new Error('Not signed data');
  const signed = kids(kids(kids(info)[1])[0]);
  const contentType = oid(kids(signed[2])[0]);
  const certs = signed.find((n) => n.tagClass === CTX && n.type === 0);
  if (!certs || !kids(certs).length) throw new Error('The signature carries no signer certificate');
  const signerInfo = kids(kids(signed[signed.length - 1])[0]);
  const named = signerInfo[1].constructed && kids(signerInfo[1])[1] ? der(kids(signerInfo[1])[1]) : '';
  const signer = kids(certs).find((c) => serialOf(c) === named) ?? kids(certs)[0];
  const digestAlgorithm = oid(kids(signerInfo[2])[0]);
  const attrs = signerInfo[3].tagClass === CTX && signerInfo[3].type === 0 ? signerInfo[3] : undefined;
  const algorithm = signerInfo[attrs ? 4 : 3];
  const signature = bin(signerInfo[attrs ? 5 : 4]);
  let toVerify = toBinary(content);
  let bound = true;
  if (attrs) {
    const find = (id: string) => kids(attrs).find((a) => oid(kids(a)[0]) === id);
    const hash = find(MESSAGE_DIGEST);
    const type = find(CONTENT_TYPE);
    bound = !!hash && bin(kids(kids(hash)[1])[0]) === digest(digestAlgorithm, toBinary(content)) && (!type || oid(kids(kids(type)[1])[0]) === contentType);
    toVerify = der(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, kids(attrs)));
  }
  let signatureOk = false;
  try {
    signatureOk = bound && verifySignature(readCertificate(signer).spki, algorithm, toVerify, signature, digestAlgorithm);
  } catch {
    signatureOk = false;
  }
  return { contentType, signer, signatureOk };
}
