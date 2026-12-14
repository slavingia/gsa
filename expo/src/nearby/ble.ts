// Reads over Bluetooth Low Energy on a phone, in mdoc peripheral server mode: the holder's phone advertises the
// service UUID from its QR code, and this phone, the central, finds it, connects and talks to it. Native builds only:
// see ble.web.ts for the browser. Not yet run against a real wallet: see the PR for what has and has not been tried.
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, State, type Device } from 'react-native-ble-plx';

import { fromBase64, toBase64 } from './cbor';
import type { Engagement } from './engagement';
import { gattTransport, type GattLink } from './gatt';
import { standInFor } from './holder';
import type { Transport } from './session';

let manager: BleManager | null = null;
const ble = () => (manager ??= new BleManager());

async function permitted(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (Number(Platform.Version) >= 31) {
    const got = await PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]);
    return Object.values(got).every((g) => g === PermissionsAndroid.RESULTS.GRANTED);
  }
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)) === PermissionsAndroid.RESULTS.GRANTED;
}

/** True when Bluetooth is on, or may still be turning on, and this phone can use it. */
export async function bleAvailable(): Promise<boolean> {
  try {
    const state = await ble().state();
    return state !== State.Unsupported && state !== State.Unauthorized;
  } catch {
    return false;
  }
}

function poweredOn(timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sub.remove();
      reject(new Error('Turn on Bluetooth to read the ID.'));
    }, timeoutMs);
    const sub = ble().onStateChange((state) => {
      if (state !== State.PoweredOn) return;
      clearTimeout(timer);
      sub.remove();
      resolve();
    }, true);
  });
}

function scan(service: string, timeoutMs: number): Promise<Device> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ble().stopDeviceScan();
      reject(new Error('The other phone was not found. Keep it close, with the code on screen.'));
    }, timeoutMs);
    ble()
      .startDeviceScan([service], null, (error, device) => {
        if (error) {
          clearTimeout(timer);
          ble().stopDeviceScan();
          reject(new Error(error.message));
        } else if (device) {
          clearTimeout(timer);
          ble().stopDeviceScan();
          resolve(device);
        }
      })
      .catch(reject);
  });
}

/** Finds the holder's phone, connects, and starts the mdoc service on it. */
export async function connectBle(engagement: Engagement): Promise<Transport> {
  // The sample holder is in this app, not on another phone, so it is reached directly.
  const standIn = standInFor(engagement);
  if (standIn) return standIn.connect();

  const service = engagement.ble?.peripheralServer ? engagement.ble.peripheralServerUuid : undefined;
  if (!service) throw new Error('That phone offers a way to connect this reader does not use yet.');
  if (!(await permitted())) throw new Error('Allow Bluetooth to read the ID.');
  await poweredOn(5000);
  const found = await scan(service, 20000);
  const device = await ble().connectToDevice(found.id, { requestMTU: 517, timeout: 10000 });
  await device.discoverAllServicesAndCharacteristics();
  // ble-plx reports the ATT MTU on both platforms; on iOS it is the largest write plus the 3-byte header.
  const mtu = Math.max(23, device.mtu || 23);

  // Notifications are turned on asynchronously; give them a moment before the first write so no reply is missed.
  let settled: Promise<void> | null = null;
  const link: GattLink = {
    mtu,
    write: async (characteristic, value) => {
      await (settled ??= new Promise((r) => setTimeout(r, 300)));
      await ble().writeCharacteristicWithoutResponseForDevice(device.id, service, characteristic, toBase64(value));
    },
    read: async (characteristic) => fromBase64((await ble().readCharacteristicForDevice(device.id, service, characteristic)).value ?? ''),
    subscribe: (characteristic, onValue, onError) => {
      const sub = ble().monitorCharacteristicForDevice(device.id, service, characteristic, (error, c) => {
        if (error) onError(new Error(error.message));
        else if (c?.value) onValue(fromBase64(c.value));
      });
      return () => sub.remove();
    },
    disconnect: async () => {
      await ble().cancelDeviceConnection(device.id);
    },
  };
  try {
    return await gattTransport(link);
  } catch (e) {
    await link.disconnect().catch(() => {});
    throw e;
  }
}
