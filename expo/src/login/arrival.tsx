import { useEffect, type ReactNode } from 'react';

type Props = { play: boolean; front: string | null; onOpened: () => void; children: ReactNode };

export function Arrival({ play, onOpened, children }: Props) {
  useEffect(() => {
    if (play) onOpened();
  }, [play, onOpened]);
  return <>{children}</>;
}
