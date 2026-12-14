// The reader's side of the Bluetooth link in mdoc peripheral server mode, over a small GATT interface, so the same
// code runs over react-native-ble-plx on a phone (ble.ts) and over a simulated holder in the tests.
import { same, type Bytes } from './cbor';
import { Joiner, PERIPHERAL_SERVER, split, STATE_END, STATE_START } from './frames';
import type { Transport } from './session';

/** A connected GATT client on the holder's mdoc service, with its characteristics discovered. */
export type GattLink = {
  /** The negotiated ATT MTU. */
  mtu: number;
  /** Writes a characteristic without response. */
  write: (characteristic: string, value: Bytes) => Promise<void>;
  read: (characteristic: string) => Promise<Bytes>;
  /** Turns on notifications and calls back with each value; the function returned turns them off. */
  subscribe: (characteristic: string, onValue: (value: Bytes) => void, onError: (error: Error) => void) => () => void;
  disconnect: () => Promise<void>;
};

const C = PERIPHERAL_SERVER;

/**
 * Starts the mdoc service on a connected link: checks an Ident characteristic when one is given (the central client mode tables have one), listens on
 * Server2Client and State, and writes 0x01 to State. Each exchange writes one message in pieces and waits for one back.
 */
export async function gattTransport(link: GattLink, options: { ident?: { characteristic: string; value: Bytes }; timeoutMs?: number } = {}): Promise<Transport> {
  if (options.ident) {
    const ident = await link.read(options.ident.characteristic);
    if (!same(ident, options.ident.value)) throw new Error('That is not the phone that showed the code.');
  }
  const joiner = new Joiner();
  let waiting: { resolve: (b: Bytes) => void; reject: (e: Error) => void } | null = null;
  let ended = false;
  const fail = (e: Error) => {
    waiting?.reject(e);
    waiting = null;
  };
  const offData = link.subscribe(
    C.server2Client,
    (piece) => {
      let whole: Bytes | null;
      try {
        whole = joiner.push(piece);
      } catch (e) {
        fail(e as Error);
        return;
      }
      if (whole && waiting) {
        waiting.resolve(whole);
        waiting = null;
      }
    },
    fail,
  );
  const offState = link.subscribe(
    C.state,
    (value) => {
      if (value[0] === STATE_END) {
        ended = true;
        fail(new Error('The other phone ended the session.'));
      }
    },
    () => {},
  );
  await link.write(C.state, Uint8Array.of(STATE_START));

  const timeoutMs = options.timeoutMs ?? 30000;
  return {
    exchange: async (message) => {
      if (ended) throw new Error('The other phone ended the session.');
      const reply = new Promise<Bytes>((resolve, reject) => {
        const timer = setTimeout(() => fail(new Error('The other phone did not answer.')), timeoutMs);
        waiting = {
          resolve: (b) => {
            clearTimeout(timer);
            resolve(b);
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        };
      });
      for (const piece of split(message, link.mtu)) await link.write(C.client2Server, piece);
      return reply;
    },
    // Over Bluetooth the session ends with 0x02 on State (8.3.3.1.1.5) rather than a SessionData status.
    close: async () => {
      offData();
      offState();
      if (!ended) await link.write(C.state, Uint8Array.of(STATE_END)).catch(() => {});
      await link.disconnect().catch(() => {});
    },
  };
}
