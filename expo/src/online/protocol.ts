// What each protocol module hands the flow: the request to pass to the browser, and how to open the answer.
import type { ItemsRequest } from '../mdoc/types';

export type Protocol = 'org-iso-mdoc' | 'openid4vp-v1-unsigned' | 'openid4vp-v1-signed';

/** The DeviceResponse the wallet sent, and the SessionTranscript the page built for this request. */
export type Opened = { deviceResponse: Uint8Array; sessionTranscript: Uint8Array; items?: ItemsRequest };

export type Prepared = {
  protocol: Protocol;
  items: ItemsRequest;
  alternatives?: ItemsRequest[];
  signed?: boolean;
  /** The `data` of one entry in navigator.credentials.get({ digital: { requests } }). */
  data: Record<string, unknown>;
  /** Decrypts the wallet's answer. Throws when it cannot be opened. */
  open(data: unknown): Opened;
};
