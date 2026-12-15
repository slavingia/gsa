// The ICAO Public Key Directory hands out master lists as an LDIF file: text, one entry for each list, with the
// list itself in base64 under one attribute. Long values are folded onto lines that start with a space.
import forge from 'node-forge';

import { fromBinary, type Bytes } from './bytes';

/** The master lists in an ICAO PKD download, each a CMS SignedData. */
export function listsInLdif(ldif: string): Bytes[] {
  const unfolded = ldif.replace(/\r?\n /g, '');
  return [...unfolded.matchAll(/^(?:pkdMasterListContent|CscaMasterListData)::\s*(\S+)\s*$/gm)].map((m) => fromBinary(forge.util.decode64(m[1])));
}
