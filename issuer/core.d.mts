import type { Answer, Wire } from './wallet.mjs';

export type Service = {
  origin: string;
  demo: boolean;
  clientId: string;
  tenants: Record<'login' | 'ca' | 'ut', { issuer: string; name: string; root: Uint8Array }>;
  trust(): { issuers: Record<string, { name: string; organization: string; root: string }>; client_id: string; wallet_providers: string[] };
  counts(): Record<string, { issued: number; revoked: number }>;
  handle(request: Wire): Promise<Answer>;
};

export function createService(options: { origin: string; now?: () => Date; demo?: boolean; adminToken?: string }): Promise<Service>;
