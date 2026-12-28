import { advanceHandoff, type Handoff } from '../store';
import { FaceCheck } from './face-check';

export function FaceId({ handoff }: { handoff: Handoff }) {
  return <FaceCheck key={handoff.step} caption="Your Login.gov passkey" onPassed={() => advanceHandoff(handoff)} />;
}
