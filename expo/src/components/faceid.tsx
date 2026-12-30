import { advanceHandoff, changeHandoff, finishHandoff, senderNow, type Handoff, type Sender } from '../store';
import { usePhoneCheck } from './phone-check';

const PROMPTS: Record<Sender, string> = {
  accounts: 'Add your account to America',
  irs: 'Sign in to the IRS with America',
  va: 'Sign in to the VA with America',
  utah: 'Show your Utah ID for your claim',
  medicaid: 'Share with your application',
};

/** The hand-off's face check. Cancel goes back to the app that asked; anything else offers to try again. */
export function FaceId({ handoff }: { handoff: Handoff }) {
  usePhoneCheck(PROMPTS[senderNow() ?? 'irs'], (outcome) => {
    if (outcome === 'passed') advanceHandoff(handoff);
    else if (outcome === 'cancelled') void finishHandoff(handoff);
    else changeHandoff(handoff, 'retry');
  }, handoff);
  return null;
}
