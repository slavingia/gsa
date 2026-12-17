import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { forwardRef, useImperativeHandle, useRef, type Ref } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import type { Ask, Pose } from './liveness';

export type CameraState = 'ready' | 'denied' | 'none';

export type CameraHandle = { capture(): Promise<string> };

export type CameraProps = {
  mode: 'text' | 'face';
  active: boolean;
  ask?: Ask | null;
  acting?: string;
  onText?: (lines: string[]) => void;
  onFace?: (pose: Pose) => void;
  onState?: (state: CameraState) => void;
  style?: StyleProp<ViewStyle>;
};

type NativeProps = ViewProps & {
  ref?: Ref<CameraHandle>;
  mode: 'text' | 'face';
  active: boolean;
  onText?: (event: { nativeEvent: { lines: string[] } }) => void;
  onFace?: (event: { nativeEvent: Pose }) => void;
  onState?: (event: { nativeEvent: { state: CameraState } }) => void;
};

const built = Platform.OS === 'ios' && requireOptionalNativeModule<{ cameraSupported?: boolean }>('LoginDevice')?.cameraSupported === true;

const Native = built ? requireNativeView<NativeProps>('LoginDevice', 'CaptureView') : null;

export const cameras = built;

export type Access = 'granted' | 'ask' | 'denied';

export const access = async (): Promise<Access> => {
  const native = requireOptionalNativeModule<{ cameraAccess?: () => Promise<Access> }>('LoginDevice');
  return native?.cameraAccess ? native.cameraAccess() : 'granted';
};

export const acted = false;

export const Camera = forwardRef<CameraHandle, CameraProps>(function Camera({ mode, active, onText, onFace, onState, style }, handle) {
  const view = useRef<CameraHandle | null>(null);
  useImperativeHandle(handle, () => ({ capture: () => (view.current ? view.current.capture() : Promise.reject(new Error('The camera is not ready.'))) }), []);
  if (!Native) return <View style={style} />;
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#0B1220' }, style]}>
      <Native
        ref={view}
        mode={mode}
        active={active}
        onText={(event) => onText?.(event.nativeEvent.lines)}
        onFace={(event) => onFace?.(event.nativeEvent)}
        onState={(event) => onState?.(event.nativeEvent.state)}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
});
