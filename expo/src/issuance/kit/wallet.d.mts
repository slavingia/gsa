export type Jwk = { kty: string; crv: string; x: string; y: string };
export type Wire = { method: string; url: string; headers: Record<string, string>; body?: string };
export type Answer = { status: number; headers: Record<string, string>; body: string };
export type Transport = (request: Wire) => Promise<Answer>;
export type Step = 'offer' | 'metadata' | 'par' | 'attest' | 'proofing' | 'present' | 'authorize' | 'token' | 'nonce' | 'key' | 'credential' | 'verify' | 'status';
export type Trust = Record<string, { name: string; organization: string; root: Uint8Array }>;
export type Format = 'mso_mdoc' | 'dc+sd-jwt';

export type Held = {
  id: string;
  raw: string;
  format: Format;
  issuer: string;
  issuerName: string;
  name: string;
  configurationId: string;
  type: string;
  claims: Record<string, any>;
  status?: { idx: number; uri: string };
  expires: number;
  receivedAt: number;
  signedBy: { o?: string; cn?: string };
  key: { privateKey: CryptoKey; publicKey: CryptoKey; jwk: Jwk };
  holderJwk: Jwk;
  previous?: { issuer: string; document_number: string; canceled: number };
};

export type ReadOffer = {
  issuer: string;
  issuerName: string;
  name: string;
  configurationId: string;
  claims: string[];
  grant: 'pre-authorized' | 'authorization_code';
  txCode?: { length?: number; input_mode?: string; description?: string };
  proofing: boolean;
};

export type Session = { read: ReadOffer; requestUri: string; authorizeUrl: string; state: string; verifier: string; dpopNonce?: string };

export type Wanted = { id: string; format: Format; issuer: string; doctype?: string; vct?: string; claims: string[] | Record<string, string[]> };
export type PresentationRequest = { client_id: string; nonce: string; response_uri: string; purpose: string; credentials: Wanted[] };
export type IssuerPage = { issuer: string; organization: string; credential: string; wallet: string; resident: string; needs_proofing: boolean; decision_endpoint: string };

export class IssuanceError extends Error {
  constructor(step: Step, message: string, code?: string);
  step: Step;
  code?: string;
}

export const DEMO_EVIDENCE: { statement: string };

export function createWallet(options: {
  transport: Transport;
  provider: string;
  redirectUri: string;
  clientId: string;
  trust: Trust;
  now?: () => Date;
  onStep?: (step: Step) => void;
}): Promise<{
  instanceKey: Jwk;
  attest(): Promise<string>;
  readOffer(input: string | object): Promise<ReadOffer>;
  begin(read: ReadOffer): Promise<Session>;
  askProofing(session: Session): Promise<PresentationRequest>;
  present(session: Session, request: PresentationRequest, held: Held[]): Promise<{ proofed: boolean; checked: string[] }>;
  page(session: Session): Promise<IssuerPage>;
  decide(session: Session, approve: boolean): Promise<string>;
  finish(session: Session | { read: ReadOffer }, answer: { redirect?: string; txCode?: string }): Promise<Held>;
  status(credential: Held): Promise<'valid' | 'revoked'>;
}>;

export function trustFrom(document: { issuers: Record<string, { name: string; organization: string; root: string }> }): Trust;
export type TrustDocument = { issuers: Record<string, { name: string; organization: string; root: string }>; client_id: string };
export function cardNumber(credential: Held): string | undefined;
