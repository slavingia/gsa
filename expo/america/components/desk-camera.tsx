// The phone’s camera, reading the code on a computer’s screen. A browser has no camera to point at the computer drawn
// beside it, so its version is acted: see desk-camera.web.tsx.
import { CodeScanner } from '../../src/components/scanner';

type Props = { starts: string; height: number; onRead: (text: string) => void; onNothing: () => void };

export function DeskCamera({ starts, height, onRead, onNothing }: Props) {
  return <CodeScanner starts={starts} height={height} onRead={onRead} onBlocked={onNothing} />;
}
