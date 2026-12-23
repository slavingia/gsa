export function pinned(server: string | undefined, value: string | undefined): Record<string, { NSIncludesSubdomains: boolean; NSPinnedCAIdentities: Record<string, string>[] }> | null;
export function pinnedAndroid(server: string | undefined, value: string | undefined): string | null;
export const ANDROID_PINS: string;
