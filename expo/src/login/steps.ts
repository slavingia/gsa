import { assert, register, unbase64, type Signer } from './credential';
import { formWith, setupChallenge, verifyChallenge, ServerError, type Authenticator, type Page, type Server } from './server';

const need = <T>(value: T | null | undefined, what: string): T => {
  if (value === null || value === undefined) throw new ServerError('page_changed', `The sign-in server’s page has changed and the app could not find ${what}. Continue in a browser.`);
  return value;
};

export const signIn = (server: Server, page: Page, email: string, password: string) =>
  server.send(need(formWith(page, 'user[password]'), 'the sign-in form'), { 'user[email]': email.trim(), 'user[password]': password, platform_authenticator_available: 'true' });

export const enterCode = (server: Server, page: Page, code: string, remember = false) =>
  server.send(need(formWith(page, 'code'), 'the code form'), { code: code.replace(/\s/g, ''), remember_device: remember ? 'true' : null, name: null });

export const enterBackupCode = (server: Server, page: Page, code: string) =>
  server.send(need(formWith(page, 'backup_code_verification_form[backup_code]'), 'the backup code form'), { 'backup_code_verification_form[backup_code]': code.trim() });

export const chooseMethod = (server: Server, page: Page, selection: string) =>
  server.send(need(formWith(page, 'two_factor_options_form[selection]'), 'the list of methods'), { 'two_factor_options_form[selection]': selection });

export const startAccount = (server: Server, page: Page, email: string) =>
  server.send(need(formWith(page, 'user[email]'), 'the email form'), { 'user[email]': email.trim(), 'user[terms_accepted]': '1' });

export function confirmationToken(pasted: string) {
  const text = pasted.trim();
  const found = /[?&]confirmation_token=([^&\s]+)/.exec(text);
  return found ? decodeURIComponent(found[1]) : text;
}

export const confirmEmail = (server: Server, pasted: string) => server.open(`/sign_up/email/confirm?confirmation_token=${encodeURIComponent(confirmationToken(pasted))}`);

export const createPassword = (server: Server, page: Page, password: string) =>
  server.send(need(formWith(page, 'password_form[password]'), 'the password form'), { 'password_form[password]': password, 'password_form[password_confirmation]': password, platform_authenticator_available: 'true' });

export const chooseSetup = (server: Server, page: Page, selection: string) =>
  server.send(need(formWith(page, 'two_factor_options_form[selection][]'), 'the list of methods'), { 'two_factor_options_form[selection][]': [selection], platform_authenticator_available: 'true' });

export const confirmApp = (server: Server, page: Page, code: string, name: string) => server.send(need(formWith(page, 'code'), 'the code form'), { code: code.replace(/\s/g, ''), name, remember_device: null });

export const keepBackupCodes = (server: Server, page: Page) =>
  server.send(need(page.forms.find((f) => f.action.includes('backup_code')), 'the button to continue'), { 'backup_code_accepted_form[backup_code_notice_accepted]': '1' });

export async function addDeviceKey(server: Server, page: Page, signer: Signer, id: Uint8Array) {
  const asked = need(setupChallenge(page), 'the request for a key');
  const made = await register(signer, { origin: server.origin, challenge: asked.challenge, id });
  return server.send(asked.form, { ...made, remember_device: null });
}

export function deviceKeyAsked(page: Page, ids: string[]) {
  const asked = verifyChallenge(page);
  const mine = asked?.credentials.find((c) => ids.includes(c.id));
  return asked && mine ? { ...asked, id: mine.id } : null;
}

export async function useDeviceKey(server: Server, page: Page, signer: Signer, ids: string[]) {
  const asked = need(deviceKeyAsked(page, ids), 'a request for this phone’s key');
  const made = await assert(signer, { origin: server.origin, challenge: asked.challenge, id: unbase64(asked.id) });
  return server.send(asked.form, { ...made, platform: 'true', remember_device: null });
}

export const signOut = (server: Server, page: Page) => server.send(need(page.forms.find((f) => /\/logout$/.test(f.action)), 'the sign-out button'), {});

export const removeKey = (server: Server, page: Page, key: Authenticator) => server.api<{ success?: boolean; error?: string }>('DELETE', key.remove, page.csrf);

export type ChipEvidence = {
  nonce: string;
  sod: string;
  data_groups: Record<string, string>;
  device: { access: string; clone_checks: { method: string; ok: boolean }[] };
};

export type ChipAnswer = {
  verified: boolean;
  test_mode?: boolean;
  error?: string;
  claims?: { given_name: string; family_name: string; birthdate: string; document_expires: string };
  checks?: { passive_authentication: string; clone: string; current: boolean };
};

export async function chipNonce(server: Server, page: Page) {
  const answer = await server.api<{ nonce: string }>('GET', '/api/verify/passport_chip', page.csrf);
  return answer.status === 200 && answer.body?.nonce ? answer.body.nonce : null;
}

export const sendChip = (server: Server, page: Page, evidence: ChipEvidence) => server.api<ChipAnswer>('POST', '/api/verify/passport_chip', page.csrf, evidence);
