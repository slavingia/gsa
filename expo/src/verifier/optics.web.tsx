import { decodeQR } from 'qr/decode.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { FaceCheck } from '../components/face-check';
import { scanCode, showCode } from './channel';
import { renderCode, type Frame } from './qr';

function Picture({ frame, size, publish }: { frame: Frame; size: number; publish?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const { width, height, data } = frame;
    const pixels = ctx.createImageData(width, height);
    pixels.data.set(data);
    ctx.putImageData(pixels, 0, 0);
    if (publish) return showCode(() => {
      const { data } = ctx.getImageData(0, 0, width, height);
      return { width, height, data };
    });
  }, [frame, publish]);
  return (
    <canvas aria-hidden ref={ref} width={frame.width} height={frame.height} style={{ width: size, height: size, imageRendering: 'pixelated' }} />
  );
}

export function Display({ matrix, size }: { matrix: boolean[][]; size: number }) {
  return <Picture publish frame={renderCode(matrix, Math.round(size * 2))} size={size} />;
}

export function Camera({ size, read }: { size: number; read: (data: string | null) => void }) {
  const [frame, setFrame] = useState<Frame>();
  useEffect(() => scanCode((picture) => {
    setFrame(picture);
    let text: string | null = null;
    try {
      text = decodeQR(picture);
    } catch {}
    read(text);
  }), [read]);
  return frame ? <Picture frame={frame} size={size} /> : null;
}

export function Approval({ onPassed, onCancel }: { onPassed: () => void; onCancel: () => void }) {
  return <FaceCheck onPassed={onPassed} onCancel={onCancel} />;
}
