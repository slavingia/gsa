// The sample chooser is the browser harness's alone (`samples.web.tsx`). A phone build resolves this file, which draws
// nothing, so no sample person is in the store app at all; its `switchable` is false too, so nothing opens it.
import type { Acting } from './device';

export type Sample = { id: string; name: string; platform: 'ios' | 'android'; acting: Acting; line: string };

export type Props = { platform: 'ios' | 'android'; acting: Acting; onChoose: (sample: Sample) => void; onClose: () => void };

export function Samples(_: Props) {
  return null;
}

export type HintProps = { platform: 'ios' | 'android'; acting: Acting; onPress: () => void };

export function SampleHint(_: HintProps) {
  return null;
}
