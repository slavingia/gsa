// The shared shape of a mobile ID (an "mdoc", ISO/IEC 18013-5) as this app reads it, online and in person.
//
// Three pieces meet here, each in its own folder:
//   mdoc/    parses and checks a DeviceResponse: the issuer's signature, the digests, the validity dates, the
//            device's signature over the session, and whether the issuer is one the trust list vouches for.
//   online/  asks the phone's wallet for an ID through the browser's Digital Credentials API (ISO 18013-7).
//   nearby/  reads an ID from another phone in person (ISO 18013-5: QR or NFC engagement, then Bluetooth).
// Both readers hand the bytes they receive, and the SessionTranscript they built, to verifyDeviceResponse.

/** The mDL document type and namespace (ISO 18013-5, 7.1), and AAMVA's US namespace. */
export const MDL_DOCTYPE = 'org.iso.18013.5.1.mDL';
export const MDL_NAMESPACE = 'org.iso.18013.5.1';
export const AAMVA_NAMESPACE = 'org.iso.18013.5.1.aamva';
export const PHOTO_ID_DOCTYPE = 'org.iso.23220.photoid.1';
export const PHOTO_ID_NAMESPACE = 'org.iso.23220.1';
export const ID_PASS_DOCTYPE = 'com.google.wallet.idcard.1';
export const ID_PASS_NAMESPACE = MDL_NAMESPACE;
export const DOC_TYPES = [MDL_DOCTYPE, PHOTO_ID_DOCTYPE, ID_PASS_DOCTYPE];
export const DOC_TYPE_NAME: Record<string, string> = { [MDL_DOCTYPE]: 'Driver’s license or state ID', [PHOTO_ID_DOCTYPE]: 'ID pass (photo ID)', [ID_PASS_DOCTYPE]: 'ID pass' };

/** What a reader asks for: the elements it wants from each namespace, and whether it intends to keep each one. */
export type ItemsRequest = {
  docType: string;
  nameSpaces: Record<string, Record<string, boolean /* intentToRetain */>>;
};

/** One check the app ran on a response, in the order it ran them, so a screen can show each with its result. */
export type Check = { name: string; ok: boolean; detail?: string };

/** Who signed the ID, and whether a trust list vouches for them. */
export type Issuer = {
  /** The issuing authority as its certificate names it, such as "Maryland MVA". */
  name: string;
  /** ISO 3166 country code, and the state or province where the certificate names one ("US", "US-MD"). */
  country?: string;
  state?: string;
  /** True when the document signer chains to a root on the trust list in use. */
  trusted: boolean;
  /**
   * Where the trust came from: AAMVA's Digital Trust Service list, the app's own sample issuer (only ever for the
   * sample IDs the prototype makes), or nothing.
   */
  trustSource: 'vical' | 'state' | 'sample' | 'none';
};

export type Verified = {
  /** True only when every check passed and the issuer is trusted. */
  ok: boolean;
  docType: string;
  issuer: Issuer;
  /** The elements that came back, by namespace then element identifier, decoded to plain values (dates as strings). */
  elements: Record<string, Record<string, unknown>>;
  /** When the issuer signed it, and the window it is valid in. */
  validity: { signed: string; validFrom: string; validUntil: string };
  checks: Check[];
};

/** A root certificate a trust list vouches for, with the jurisdiction it belongs to. */
export type TrustAnchor = { certificate: Uint8Array /* DER */; name: string; country?: string; state?: string };
export type TrustList = { source: 'vical' | 'state' | 'sample'; anchors: TrustAnchor[]; issued?: string; version?: string };

/**
 * Implemented in mdoc/verify.ts. Checks a DeviceResponse (CBOR bytes) that answered a request made in the session the
 * transcript describes (CBOR-encoded SessionTranscript, ISO 18013-5, 9.1.5.1; for online presentation, the one
 * ISO 18013-7 or OpenID4VP defines). It never throws for a bad response: it returns ok false and says which check failed.
 */
export type VerifyDeviceResponse = (
  deviceResponse: Uint8Array,
  sessionTranscript: Uint8Array,
  options?: { trust?: TrustList[]; now?: Date; readerKey?: Uint8Array /* the reader's ephemeral P-256 private key, to check a deviceMac */ },
) => Promise<Verified>;

/**
 * Implemented in mdoc/sample.ts. The prototype's own sample issuer and holder: answers a request for one of the sample
 * people in data.ts with a DeviceResponse signed by a sample IACA root and a sample device key, so the story and the
 * tests run in a browser and a simulator, where there is no real wallet. Never used for a real ID.
 */
export type SampleHolder = (options: {
  request: ItemsRequest;
  sessionTranscript: Uint8Array;
  person?: string;
}) => Promise<Uint8Array>;
