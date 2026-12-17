import type { ReactNode } from 'react';

import { Door } from './door';

type Props = { home: boolean; play: boolean; onOpened: () => void; front: ReactNode; children: ReactNode };

export function Arrival({ home, play, onOpened, front, children }: Props) {
  return (
    <Door open={home} cut={!play} onOpened={onOpened} front={front}>
      {children}
    </Door>
  );
}
