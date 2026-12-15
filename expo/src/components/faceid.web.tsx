import { advanceHandoff, type Handoff } from '../store';
import { FaceCheck } from './face-check';

export function FaceId({ handoff }: { handoff: Handoff }) {
  return <FaceCheck key={handoff.step} onPassed={() => advanceHandoff(handoff)} />;
}
