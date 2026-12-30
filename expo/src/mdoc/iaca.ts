import { sha256 } from '@noble/hashes/sha2.js';
import { unzipSync } from 'fflate';
import forge from 'node-forge';

import { fromBinary, hex, unhex } from '../chip/bytes';
import type { TrustAnchor, TrustList } from './types';
import { readCert, signedBy, type Cert } from './x509';

export type IacaSource = {
  id: string;
  state?: string;
  sandbox?: boolean;
  name: string;
  url: string;
  linkedFrom: string;
  seen: string;
  sha256: string[];
  terms: string;
};

export const IACA_SOURCES: IacaSource[] = [
  {
    id: 'CA',
    state: 'US-CA',
    name: 'California DMV',
    // The DMV also links its root from www.dmv.ca.gov/portal/ca-dmv-wallet/mdl-for-technology-developers/, next to a
    // root for test credentials ("California DMV Root CA UAT"). The test one is not listed here: only invited testers
    // hold an ID signed under it.
    url: 'https://trust.dmv.ca.gov/certificates/ca-dmv-iaca-root-ca-crt.cer',
    linkedFrom: 'https://developers.google.com/wallet/identity/verify/supported-issuers-iaca-certs',
    seen: '2026-12-14',
    sha256: ['AECA3C4494A6B66AD32805CE9391388FD3B4B0890E420EA62FC2B097CEA23C5D'],
    terms: 'No redistribution terms found on trust.dmv.ca.gov.',
  },
  {
    id: 'HI',
    state: 'US-HI',
    name: 'Hawaii Department of Transportation',
    url: 'https://hidot.hawaii.gov/highways/files/2024/08/2024_HI_IACA_Root.zip',
    linkedFrom: 'https://hidot.hawaii.gov/highways/mobile-driver-license/',
    seen: '2026-12-14',
    sha256: ['25BD462A463B6FE838FBCB1A214C74081E6E858F06CD18F4A8CFF93605315234'],
    terms: 'Offered to businesses for their reader devices. No redistribution terms found.',
  },
  {
    id: 'NM',
    state: 'US-NM',
    name: 'New Mexico Motor Vehicle Division',
    url: 'https://www.mvd.newmexico.gov/wp-content/uploads/2025/10/New-Mexico-IACA-Certificate.zip',
    linkedFrom: 'https://developers.google.com/wallet/identity/verify/supported-issuers-iaca-certs',
    seen: '2026-12-14',
    sha256: ['C7878ED308233358DA7055768A0C20A9DAFEDA0856EB88C330D2B6658460BCE3', 'E69C8CD35DBF26A6E2C717D01CEB354E156FA1F35B98159DDE99831422AAE6E5'],
    terms: 'No redistribution terms found. The second certificate in the archive is a link certificate signed by the earlier root, and is left out.',
  },
  {
    id: 'PR',
    state: 'US-PR',
    name: 'Puerto Rico Department of Transportation and Public Works',
    url: 'https://docs.pr.gov/files/ID_movil-mDL/Certificado_IACA/PRDTOPProdCA.pem',
    linkedFrom: 'https://www.idmovil.pr.gov/',
    seen: '2026-12-14',
    sha256: ['DED9020BEA46090C7540724A69FBB50E814D5EA45333DFE1A78A3CD2A7F27270'],
    terms: 'No redistribution terms found on idmovil.pr.gov.',
  },
  {
    id: 'WV',
    state: 'US-WV',
    name: 'West Virginia Division of Motor Vehicles',
    url: 'https://webapps.transportation.wv.gov/TWS/misctest/WVmIDRoot2nd.zip',
    linkedFrom: 'https://dmv.wv.gov/node/596',
    seen: '2026-12-14',
    sha256: ['8E04B65CCB9D3E4313F61C214BB131BAE76A47C4635F196DB0B54597CC90C0A9'],
    terms: 'No redistribution terms found. No fingerprint is published by the state to compare with.',
  },
  {
    id: 'GOOGLE-US',
    name: 'Google Wallet ID pass (United States)',
    url: 'https://developers.google.com/wallet/identity/verify/assets/Google_IACA_Root_US.cer',
    linkedFrom: 'https://developers.google.com/wallet/identity/verify/supported-issuers-iaca-certs',
    seen: '2026-12-14',
    sha256: ['2FA839CF8E08C3579F593CA85D0C0F75A077C4A434C0059DCA9FCDF13B9A5B05'],
    terms: 'The page is under CC BY 4.0 "except as otherwise noted"; whether that covers the certificate file is not stated.',
  },
  {
    id: 'GOOGLE-SANDBOX',
    sandbox: true,
    name: 'Google Wallet sandbox test issuer (Utopia)',
    url: 'https://developers.google.com/wallet/identity/verify/assets/Google_Sandbox_IACA_Root_US.pem',
    linkedFrom: 'https://developers.google.com/wallet/identity/verify/supported-issuers-iaca-certs',
    seen: '2026-12-14',
    sha256: ['72A42BE2C9ACAECA90671D1AC29BC0759F3189D1930B826E3DD9F4AC33693D71'],
    terms: 'Test use only. Loaded only with --sandbox, and never into a build that reads real IDs for a decision.',
  },
];

const PEM = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/g;

export function certificatesIn(bytes: Uint8Array): Uint8Array[] {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return Object.values(unzipSync(bytes)).flatMap(certificatesIn);
  const text = new TextDecoder().decode(bytes);
  const blocks = [...text.matchAll(PEM)].map((m) => fromBinary(forge.util.decode64(m[1].replace(/\s+/g, ''))));
  if (blocks.length) return blocks;
  return bytes[0] === 0x30 ? [bytes] : [];
}

export const fingerprint = (der: Uint8Array) => hex(sha256(der)).toUpperCase();

export type Imported = { state?: string; name: string; hex: string; sha256: string; notAfter: string };

export function importSource(source: IacaSource, bytes: Uint8Array, now = new Date(), acceptNew = false): { kept: Imported[]; skipped: string[] } {
  const kept: Imported[] = [];
  const skipped: string[] = [];
  const found = certificatesIn(bytes);
  if (!found.length) throw new Error(`${source.id}: no certificate in the download`);
  for (const der of found) {
    const print = fingerprint(der);
    let cert: Cert;
    try {
      cert = readCert(der);
    } catch {
      skipped.push(`${print.slice(0, 16)}: not a certificate`);
      continue;
    }
    const label = cert.subjectNames.CN ?? print.slice(0, 16);
    if (!source.sha256.includes(print) && !acceptNew) throw new Error(`${source.id}: ${label} has fingerprint ${print}, which is not the one recorded on ${source.seen}. Confirm it with the issuer, then run again with --accept-new`);
    if (!signedBy(cert, cert)) skipped.push(`${label}: not a self-signed root`);
    else if (now < cert.notBefore || now > cert.notAfter) skipped.push(`${label}: outside its dates (until ${cert.notAfter.toISOString().slice(0, 10)})`);
    else kept.push({ state: source.state, name: source.name, hex: hex(der).toUpperCase(), sha256: print, notAfter: cert.notAfter.toISOString() });
  }
  return { kept, skipped };
}

export function stateTrust(entries: { state?: string; name: string; hex: string }[] | undefined): TrustList | undefined {
  if (!entries?.length) return undefined;
  const anchors: TrustAnchor[] = [];
  for (const e of entries) {
    try {
      const certificate = unhex(e.hex);
      readCert(certificate);
      anchors.push({ certificate, name: e.name, country: 'US', state: e.state });
    } catch {
      continue;
    }
  }
  return anchors.length ? { source: 'state', anchors } : undefined;
}
