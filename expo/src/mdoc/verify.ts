// TEMPORARY stub until mdoc-verify merges. The real verifyDeviceResponse (issue #8) replaces this file.
import type { VerifyDeviceResponse } from './types';

export const verifyDeviceResponse: VerifyDeviceResponse = async () => ({
  ok: false,
  docType: '',
  issuer: { name: 'Not checked', trusted: false, trustSource: 'none' },
  elements: {},
  validity: { signed: '', validFrom: '', validUntil: '' },
  checks: [{ name: 'Response checked', ok: false, detail: 'The verifier is not in this build yet' }],
});
