// Browser harness: the phone’s camera, pointed at the computer on the desk beside it. The page that plays the phone
// hands over the picture on that screen (lookAtComputer in apps/phone.ts). It is drawn here as a camera would show
// it, and the code is read out of the picture by the reader a real camera frame goes through.
import jsQR from 'jsqr';
import { useEffect, useEffectEvent, useRef } from 'react';

import { lookAtComputer } from '../../src/apps/phone';

type Props = { starts: string; height: number; onRead: (text: string) => void; onNothing: () => void };

const corner = { position: 'absolute', width: 26, height: 26, borderColor: '#FFFFFF', borderStyle: 'solid', borderWidth: 0 } as const;

export function DeskCamera({ starts, height, onRead, onNothing }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const read = useEffectEvent(onRead);
  const nothing = useEffectEvent(onNothing);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void lookAtComputer().then((image) => {
      if (!live) return;
      const found = image ? jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' }) : null;
      if (!image || !found?.data.startsWith(starts)) return nothing();
      const view = canvas.current;
      const context = view?.getContext('2d');
      if (view && context) {
        view.width = image.width;
        view.height = image.height;
        context.putImageData(image, 0, 0);
        view.style.opacity = '1';
      }
      // A moment in view, as a camera takes to find a code.
      timer = setTimeout(() => live && read(found.data), 900);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [starts]);
  const side = Math.min(height - 44, 190);
  return (
    <div role="img" aria-label="Camera, acted. It is shown the code on the computer’s screen." style={{ position: 'relative', height, borderRadius: 12, backgroundColor: '#0B1220', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <canvas ref={canvas} style={{ width: side - 26, height: side - 26, borderRadius: 4, opacity: 0, imageRendering: 'pixelated' }} />
      <div style={{ position: 'absolute', width: side, height: side }}>
        <div style={{ ...corner, top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 }} />
        <div style={{ ...corner, top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 }} />
        <div style={{ ...corner, bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 }} />
        <div style={{ ...corner, bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 }} />
      </div>
    </div>
  );
}
