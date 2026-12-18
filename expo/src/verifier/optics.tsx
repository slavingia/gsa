import * as Brightness from 'expo-brightness';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Authentication from 'expo-local-authentication';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '../components/glass';

function useBrightness() {
  useEffect(() => {
    let saved: number | null = null;
    let system = false;
    let change = Promise.resolve();
    const update = (active: boolean) => {
      change = change.then(async () => {
        if (active && saved === null) {
          system = Platform.OS === 'android' && await Brightness.isUsingSystemBrightnessAsync();
          saved = await Brightness.getBrightnessAsync();
          await Brightness.setBrightnessAsync(1);
        } else if (!active && saved !== null) {
          if (system) await Brightness.restoreSystemBrightnessAsync();
          else await Brightness.setBrightnessAsync(saved);
          saved = null;
        }
      }).catch(() => {});
    };
    update(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (state) => update(state === 'active'));
    return () => {
      sub.remove();
      update(false);
    };
  }, []);
}

export function Display({ matrix, size }: { matrix: boolean[][]; size: number }) {
  useBrightness();
  const path = useMemo(() => matrix.map((row, y) => {
    let stripe = '';
    for (let x = 0; x < row.length;) {
      if (!row[x]) {
        x++;
        continue;
      }
      const from = x;
      while (row[x]) x++;
      stripe += `M${from} ${y}H${x}v1H${from}Z`;
    }
    return stripe;
  }).join(''), [matrix]);
  return (
    <Svg aria-hidden width={size} height={size} viewBox={`0 0 ${matrix.length} ${matrix.length}`}>
      <Path d={path} fill="#000000" />
    </Svg>
  );
}

export function Camera({ size, read }: { size: number; read: (data: string | null) => void }) {
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);
  useEffect(() => {
    if (permission && !permission.granted && !permission.canAskAgain) read(null);
  }, [permission, read]);
  if (!permission) return null;
  if (!permission.granted) return (
    <View style={{ width: size - 36 }}>
      <Button label="Allow camera access" onPress={() => request().catch(() => read(null))} />
    </View>
  );
  return (
    <CameraView
      style={{ width: size, height: size }}
      facing="back"
      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onMountError={() => read(null)}
      onBarcodeScanned={({ raw, data }) => {
        const text = raw ?? data;
        if (done.current || !text) return;
        done.current = true;
        read(text);
      }}
    />
  );
}

export function Approval({ onPassed, onCancel }: { onPassed: () => void; onCancel: () => void }) {
  const [decision] = useState(() => ({ onPassed, onCancel }));
  useEffect(() => {
    let live = true;
    Authentication.authenticateAsync({
      promptMessage: 'Show your answers',
      disableDeviceFallback: true,
      fallbackLabel: '',
      biometricsSecurityLevel: 'strong',
    }).then((result) => {
      if (live) (result.success ? decision.onPassed : decision.onCancel)();
    }, () => {
      if (live) decision.onCancel();
    });
    return () => { live = false; };
  }, [decision]);
  return null;
}
