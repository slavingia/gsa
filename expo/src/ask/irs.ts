// One question America puts to another agency's app: where is my refund? America cannot see into a person's IRS
// account, so it opens the IRS app with the question, the IRS app asks the person (irs/app/refund-status.tsx), and
// the answer comes back through the phone as a link. It is the shape of an OAuth consent: leave for the one who
// holds the record, agree there, come back. A link is untrusted, so an answer counts only if it carries back the
// state America sent with the question and says one of the few things the IRS app can say.

/** What the IRS app can say about a refund, or that the person said no there. */
export const SAYS = ['approved', 'sending', 'sent', 'declined'] as const;
export type Said = (typeof SAYS)[number];

/** The state that goes out with a question: twelve random bytes, as `newAsking` in the store writes them. */
export const STATE = /^[\w-]{16}$/;

/** The IRS app's reply to the question that is out. Anything else is nothing. */
export function readReply(asking: string | null, params: Record<string, string | undefined>): Said | null {
  if (!asking || !STATE.test(asking) || params.state !== asking) return null;
  return SAYS.find((said) => said === params.answer) ?? null;
}
