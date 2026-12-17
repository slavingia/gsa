export function pinned(server: string | undefined, value: string | undefined): Record<string, { NSIncludesSubdomains: boolean; NSPinnedCAIdentities: Record<string, string>[] }> | null;
