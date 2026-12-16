export const AGENCIES: { id: string; name: string; domains: string[]; templates: Record<string, { category: string; receipt?: boolean; title: { en: string; es: string } }> }[];
export const ACCOUNTS: { id: string; name: string }[];
export const QUOTAS: Record<string, number>;
export const PLAINTEXT_FIELDS: string[];
export const ISSUERS: Record<string, { issuer: string; agency: string }>;
export const INTEGRATIONS: { id: string; issuer: string; agency: string; name: string; domains: string[] }[];
export const STAFF: { id: string; name: string; email: string; integrations: string[]; reviewer?: boolean }[];
export const TRIAL: { recipients: number; perDay: number };
export const LANGUAGES: string[];
