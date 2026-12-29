// The browser keeps the errand in the tab's session storage (see leaveForAgency in the store).
export async function keepErrand(_record: string) {}

export function takeErrand(): string | null {
  return null;
}
