export const RESIDENT: {
  id: string;
  given_name: string;
  family_name: string;
  birth_date: string;
  california: { document_number: string; issue_date: string; expiry_date: string; address: string; city: string; postal_code: string };
  utah: { address: string; city: string; postal_code: string };
  verified_at: string;
};
export const VCT: { person: string; sedi: string };
export const DEMO_KEY_STORAGE: string;
export const HARDWARE_KEY_STORAGE: string[];
export const TENANTS: Record<'login' | 'ca' | 'ut', { name: string; organization: string }>;
