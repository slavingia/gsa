import { X509Certificate } from 'node:crypto';

export class Refused extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const refuse = (code, message) => {
  throw new Refused(code, message);
};

export function trusted(certificates, roots, now = new Date()) {
  if (!certificates.length) refuse('chain_missing', 'No certificates were sent.');
  if (!roots.length) refuse('roots_missing', 'No root certificate is configured, so nothing can be trusted.');
  const chain = certificates.map((der) => {
    try {
      return new X509Certificate(Buffer.from(der));
    } catch {
      return refuse('chain_unreadable', 'A certificate could not be read.');
    }
  });
  const anchors = roots.map((pem) => new X509Certificate(pem));
  for (const [i, cert] of chain.entries()) {
    if (new Date(cert.validFrom) > now || new Date(cert.validTo) < now) refuse('chain_expired', 'A certificate is outside its dates.');
    const issuer = chain[i + 1];
    if (issuer && !(cert.checkIssued(issuer) && cert.verify(issuer.publicKey))) refuse('chain_broken', 'The certificates do not sign one another.');
  }
  const last = chain[chain.length - 1];
  const anchor = anchors.find((root) => root.publicKey.equals(last.publicKey) || (last.checkIssued(root) && last.verify(root.publicKey)));
  if (!anchor) refuse('chain_untrusted', 'The certificates do not lead to a trusted root.');
  return chain;
}
