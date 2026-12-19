import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { squares } from '../zk/qr';

/**
 * A QR code a camera can read, with its quiet border. The placeholder on other cards’ code screens does not scan;
 * this one does, because what it carries is a question or a proof about a sealed amount and never the amount.
 */
export function Code({ text, size, label }: { text: string; size: number; label: string }) {
  const { d, side } = useMemo(() => {
    const rows = squares(text);
    let path = '';
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        let end = x;
        while (row[end + 1]) end++;
        path += `M${x + 4} ${y + 4}h${end - x + 1}v1h-${end - x + 1}z`;
        x = end;
      }
    });
    return { d: path, side: rows.length + 8 };
  }, [text]);
  return (
    <Svg accessibilityRole="image" accessibilityLabel={label} width={size} height={size} viewBox={`0 0 ${side} ${side}`}>
      <Rect width={side} height={side} fill="#FFFFFF" />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}
