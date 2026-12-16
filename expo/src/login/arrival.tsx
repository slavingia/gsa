import type { ReactNode } from 'react';

import { Door } from './door';

type Props = { play: boolean; onOpened: () => void; children: ReactNode };

export function Arrival({ play, onOpened, children }: Props) {
  return (
    <Door open from={play ? 'shut' : undefined} onOpened={onOpened}>
      {children}
    </Door>
  );
}
