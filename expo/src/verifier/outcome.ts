export type Outcome = { kind: 'approved' | 'rejected' | 'undecided' } | { kind: 'failed'; why: string };

const WHY: Record<string, string> = {
  cancelled: 'The check was closed before an ID was shown.',
  notSupported: 'This iPhone cannot read a mobile ID.',
  notAllowed: 'This build is not allowed to read a mobile ID. It needs Apple’s ID Verifier Display Only capability.',
  networkUnavailable: 'The first check needs a network connection.',
  serviceUnavailable: 'Apple’s reader service is not answering. Try again in a moment.',
  systemBusy: 'This iPhone is busy. Try again in a moment.',
  sessionExpired: 'The reader session ran out. Try again.',
  invalidRequest: 'The request was not one this iPhone accepts.',
  invalidResponse: 'The other phone’s answer could not be checked.',
  invalidToken: 'The reader token was not accepted.',
};

export function outcomeOf(result: { outcome?: string; error?: string } | null | undefined): Outcome {
  if (!result || typeof result.outcome !== 'string') return { kind: 'failed', why: 'The check gave no answer.' };
  if (result.outcome === 'error') return { kind: 'failed', why: WHY[result.error ?? ''] ?? 'The check could not be finished.' };
  const word = result.outcome.toLowerCase();
  if (word.includes('approv')) return { kind: 'approved' };
  if (word.includes('reject') || word.includes('denied') || word.includes('declin')) return { kind: 'rejected' };
  return { kind: 'undecided' };
}
