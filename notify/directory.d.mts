export const AGENCIES: { id: string; name: string; domains: string[]; templates: Record<string, { category: string; receipt?: boolean; title: { en: string; es: string } }> }[];
export const ACCOUNTS: { id: string; name: string }[];
export const QUOTAS: Record<string, number>;
export const PLAINTEXT_FIELDS: string[];
export const THREADS: { waiting: number; replyDays: number; idleDays: number };
