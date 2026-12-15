// The country signing certificates the reader trusts for a real document: the master lists that
// scripts/make_masterlist.ts checked, merged and bundled. The sample chip's made-up country certificate is not
// among them.
import { MASTER_LIST, MASTER_LIST_CSCAS, TRUST_LISTS } from './masterlist';
import type { Csca } from './sod';

export { MASTER_LIST, TRUST_LISTS };

const NAMES: Record<string, string> = Object.fromEntries(TRUST_LISTS.map((l) => [l.id, l.source]));
let anchors: Csca[] | null = null;

/** Every CSCA in the master lists, with its country and the lists that carry it. The certificates are parsed only when a check needs them. */
export function masterListAnchors(): Csca[] {
  anchors ??= MASTER_LIST_CSCAS.map(([country, certificate, lists]) => ({ country, certificate, source: lists.split(',').map((id) => NAMES[id]).join(' and ') }));
  return anchors;
}
