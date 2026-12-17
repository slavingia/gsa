import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { Txt } from '../components/ui';
import { PERSON, ZONE } from './acted';
import type { Access, CameraHandle, CameraProps } from './camera';

export type { Access, CameraHandle, CameraProps, CameraState } from './camera';

export const cameras = true;

export const acted = true;

export function accessIn(search: string, allowed = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1'): Access {
  const asked = allowed ? /[?&]camera=(ask|denied)/.exec(search)?.[1] : null;
  return asked === 'ask' || asked === 'denied' ? asked : 'granted';
}

const asked = accessIn(typeof location === 'undefined' ? '' : location.search);

export const access = async (): Promise<Access> => asked;

const LINES = [ZONE.slice(0, 44), ZONE.slice(44)];
const YAW = { left: -26, right: 26, straight: 0 };

const mono = { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 9.5, lineHeight: 13, color: '#1B1B1B', letterSpacing: 0.2 } as const;

function Face({ turn = 0, size }: { turn?: number; size: number }) {
  const shift = turn / 4;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <Rect width={100} height={100} fill="#C9D3E4" />
      <Path d="M14 100c0-20 16-30 36-30s36 10 36 30z" fill="#5B6F94" />
      <Ellipse cx={50} cy={46} rx={21} ry={26} fill="#E8C9A8" />
      <Path d="M29 42c0-18 9-25 21-25s21 7 21 25c-5-10-12-13-21-13s-16 3-21 13z" fill="#4A3A2C" />
      <Circle cx={42 + shift} cy={46} r={2.2} fill="#2A2A2A" />
      <Circle cx={58 + shift} cy={46} r={2.2} fill="#2A2A2A" />
      <Path d={`M${44 + shift} 58q6 4 12 0`} stroke="#8A4B3C" strokeWidth={1.6} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export const Camera = forwardRef<CameraHandle, CameraProps>(function Camera({ mode, active, ask, acting = 'match', onText, onFace, onState, style }, handle) {
  useImperativeHandle(handle, () => ({ capture: async () => btoa(`acted-face:${acting}`) }), [acting]);
  useEffect(() => {
    if (!active) return;
    onState?.('ready');
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started < 900) return;
      if (mode === 'text') onText?.(LINES);
      else onFace?.({ count: 1, yaw: ask ? YAW[ask] : 0, roll: 0, pitch: 0, width: 0.45, x: 0.5, y: 0.5 });
    }, 300);
    return () => clearInterval(timer);
  }, [active, mode, ask, onText, onFace, onState]);
  if (mode === 'face') {
    return (
      <View style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#C9D3E4' }, style]}>
        <Face size={220} turn={ask ? YAW[ask] : 0} />
      </View>
    );
  }
  return (
    <View aria-hidden style={[{ overflow: 'hidden', backgroundColor: '#EDE9DF', padding: 12, justifyContent: 'space-between' }, style]}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Face size={62} />
        <View style={{ gap: 3 }}>
          <Txt style={{ ...mono, fontSize: 8, color: '#5C5C5C' }}>PASSPORT · INVENTED TEST DOCUMENT</Txt>
          <Txt style={mono}>{PERSON.surname}</Txt>
          <Txt style={mono}>{PERSON.givenNames}</Txt>
          <Txt style={mono}>{PERSON.born}</Txt>
          <Txt style={mono}>{PERSON.number}</Txt>
        </View>
      </View>
      <View>
        <Txt numberOfLines={1} style={mono}>{LINES[0]}</Txt>
        <Txt numberOfLines={1} style={mono}>{LINES[1]}</Txt>
      </View>
    </View>
  );
});
