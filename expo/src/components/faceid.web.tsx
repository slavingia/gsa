import { advanceHandoff, changeHandoff, type Handoff } from '../store';
import { FaceCheck } from './face-check';

export function FaceId({ handoff }: { handoff: Handoff }) {
  return <FaceCheck key={handoff.step} caption="Login with America" onPassed={() => advanceHandoff(handoff)} onCancel={() => changeHandoff(handoff, 'retry')} />;
}
