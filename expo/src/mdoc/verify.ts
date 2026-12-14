// TEMPORARY stub until mdoc-verify merges. The real verifyDeviceResponse replaces this file.
import type { VerifyDeviceResponse } from './types';

export const verifyDeviceResponse: VerifyDeviceResponse = async () => ({
  ok: false,
  docType: '',
  issuer: { name: 'Not checked', trusted: false, trustSource: 'none' },
  elements: {},
  validity: { signed: '', validFrom: '', validUntil: '' },
  checks: [{ name: 'Verifier', ok: false, detail: 'Not merged yet' }],
});
