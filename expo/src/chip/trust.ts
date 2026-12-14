// The country signing certificates the reader trusts for a real passport: the German Master List, checked and
// bundled by scripts/make_masterlist.ts. The sample chip's made-up country certificate is not among them.
import { MASTER_LIST, MASTER_LIST_CSCAS } from './masterlist';
import type { Csca } from './sod';

export { MASTER_LIST };

let anchors: Csca[] | null = null;

/** Every CSCA in the master list, with its country. The certificates are parsed only when a check needs them. */
export function masterListAnchors(): Csca[] {
  anchors ??= MASTER_LIST_CSCAS.map(([country, certificate]) => ({ country, certificate, source: MASTER_LIST.source }));
  return anchors;
}
