import { Platform } from 'react-native';

export type Method = 'app' | 'totp' | 'sms' | 'backup_code' | 'webauthn';
export type Authenticator = { id: string; method: Method; label: string; phishing_resistant: boolean };
export type ServiceProvider = { client_id: string; name: string };
export type Attribute = { name: string; label: string; value: string | null };
export type Claims = { given_name: string; family_name: string; birthdate: string; address?: string | null };

export type RequestOptions = { challenge: string; rp_id: string; allow_credentials: { id: string; type: 'public-key' }[]; user_verification: string; timeout: number };
export type CreationOptions = {
  challenge: string;
  rp: { id: string; name: string };
  user: { id: string; name: string; display_name: string };
  pub_key_cred_params: { type: 'public-key'; alg: number }[];
  authenticator_selection: { resident_key: string; user_verification: string };
  timeout: number;
};

export type Step =
  | { kind: 'email_password' }
  | { kind: 'mfa_totp'; alternatives: Authenticator[]; can_remember_device: boolean }
  | { kind: 'mfa_sms'; phone: string; alternatives: Authenticator[]; can_remember_device: boolean }
  | { kind: 'mfa_app'; number: string; device: string; expires_in: number; alternatives: Authenticator[]; can_remember_device: boolean }
  | { kind: 'setup_app'; challenge: string; server_key: JsonWebKey }
  | { kind: 'mfa_backup_code'; remaining: number; alternatives: Authenticator[]; can_remember_device: boolean }
  | { kind: 'mfa_webauthn'; public_key: RequestOptions; alternatives: Authenticator[]; can_remember_device: boolean }
  | { kind: 'enter_email' }
  | { kind: 'confirm_email'; email: string }
  | { kind: 'create_password'; email: string; min_length: number }
  | { kind: 'setup_mfa'; methods: { method: 'webauthn' | 'totp' | 'app' | 'sms' | 'backup_codes'; label: string; hint: string; phishing_resistant: boolean }[]; configured: Method[] }
  | { kind: 'setup_totp'; secret: string; otpauth_uri: string }
  | { kind: 'setup_backup_codes'; codes: string[] }
  | { kind: 'setup_phone' }
  | { kind: 'setup_phone_confirm'; phone: string }
  | { kind: 'setup_webauthn'; public_key: CreationOptions }
  | { kind: 'reset_request' }
  | { kind: 'reset_confirm'; email: string }
  | { kind: 'new_password'; min_length: number }
  | { kind: 'verify_start'; reason: string; evidence: string[]; other_ways: string[] }
  | { kind: 'verify_evidence'; evidence: string; nonce: string }
  | { kind: 'verify_review'; evidence: string; claims: Claims; test_mode: boolean }
  | { kind: 'consent'; service_provider: ServiceProvider; attributes: Attribute[]; first_time: boolean }
  | { kind: 'complete'; session_token?: string; device_token?: string; redirect_to?: string; service_provider?: ServiceProvider; declined?: boolean; next?: 'sign_in' | 'account'; email?: string; device_id?: string };

export type FlowKind = 'sign_in' | 'create_account' | 'reset_password';
export type Flow = { id: string; kind: FlowKind; step: Step; expires_at: string; service_provider: ServiceProvider | null; secret?: string };

export type Account = {
  email: string;
  pending_email: string | null;
  identity_verified: boolean;
  profile: Claims | null;
  authenticators: Authenticator[];
  connected_services: { client_id: string; name: string; attributes: string[]; connected_at: string }[];
  remembered_devices: number;
  text_messages: 'on' | 'existing' | 'off';
  move_off_text_messages: boolean;
  history: { event: string; at: string }[];
};

export type Inbox = { notice: string; messages: { kind: 'email' | 'sms' | 'push'; to: string; text: string; code: string | null; at: string }[]; authenticator_codes: { email: string; code: string }[] };

export class IdpError extends Error {
  code: string;
  field?: string;
  retryAfter?: number;
  attemptsRemaining?: number;
  constructor(code: string, message: string, extra: { field?: string; retry_after?: number; attempts_remaining?: number } = {}) {
    super(message);
    this.code = code;
    this.field = extra.field;
    this.retryAfter = extra.retry_after;
    this.attemptsRemaining = extra.attempts_remaining;
  }
}

export const API = process.env.EXPO_PUBLIC_IDP_API ?? 'http://127.0.0.1:4180';

const web = Platform.OS === 'web' && typeof sessionStorage !== 'undefined';
const arrival = web ? new URLSearchParams(location.search) : null;
let arrived = arrival?.get('authorization') ? { authorization: arrival.get('authorization') as string, create: arrival.get('flow') === 'create_account' } : null;

export function takeArrival() {
  const from = arrived;
  arrived = null;
  return from;
}
const memory = new Map<string, string>();

export const keep = {
  get: (key: string) => (web ? sessionStorage.getItem(`idp:${key}`) : memory.get(key)) ?? null,
  set: (key: string, value: string | null) => {
    if (value === null) {
      if (web) sessionStorage.removeItem(`idp:${key}`);
      else memory.delete(key);
    } else if (web) sessionStorage.setItem(`idp:${key}`, value);
    else memory.set(key, value);
  },
};

async function call<T>(method: string, path: string, { body, bearer }: { body?: unknown; bearer?: string | null } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new IdpError('api_unreachable', 'The API is not running.');
  }
  if (response.status === 204) return undefined as T;
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new IdpError(json?.error?.code ?? 'server_error', json?.error?.message ?? 'Something went wrong.', json?.error ?? {});
  return json as T;
}

export async function reachable() {
  try {
    await call('GET', '/api/health');
    return true;
  } catch {
    return false;
  }
}

function remember(flow: Flow) {
  if (flow.secret) keep.set('flow', JSON.stringify({ id: flow.id, secret: flow.secret }));
  if (flow.step.kind === 'complete') {
    keep.set('flow', null);
    if (flow.step.session_token) keep.set('session', flow.step.session_token);
    if (flow.step.device_token) keep.set('device', flow.step.device_token);
  }
  return flow;
}

const current = () => JSON.parse(keep.get('flow') ?? 'null') as { id: string; secret: string } | null;

export const idp = {
  start: async (kind: FlowKind, authorization?: string | null) => remember(await call<Flow>('POST', '/api/v1/flows', { body: { kind, authorization: authorization ?? undefined } })),
  resume: async () => {
    const flow = current();
    if (!flow) return null;
    try {
      return await call<Flow>('GET', `/api/v1/flows/${flow.id}`, { bearer: flow.secret });
    } catch (error) {
      if (error instanceof IdpError && error.code === 'api_unreachable') throw error;
      keep.set('flow', null);
      return null;
    }
  },
  submit: async (step: string, input: Record<string, unknown> = {}) => {
    const flow = current();
    if (!flow) throw new IdpError('flow_not_found', 'That sign-in was not found. Start again.');
    const device = step === 'email_password' ? keep.get('device') : null;
    return remember(await call<Flow>('POST', `/api/v1/flows/${flow.id}/steps/${step}`, { bearer: flow.secret, body: device ? { ...input, device_token: device } : input }));
  },
  cancel: async () => {
    const flow = current();
    keep.set('flow', null);
    if (flow) await call('DELETE', `/api/v1/flows/${flow.id}`, { bearer: flow.secret }).catch(() => undefined);
  },
  authorization: (id: string) => call<{ service_provider: ServiceProvider & { tier: string }; attributes: { name: string; label: string }[]; acr: string }>('GET', `/api/v1/authorizations/${id}`),
  signedIn: () => keep.get('session') !== null,
  account: () => call<Account>('GET', '/api/v1/account', { bearer: keep.get('session') }),
  changeEmail: (email: string) => call<Account>('POST', '/api/v1/account/email', { bearer: keep.get('session'), body: { email } }),
  confirmEmail: (code: string) => call<Account>('POST', '/api/v1/account/email/confirm', { bearer: keep.get('session'), body: { code } }),
  changePassword: (current_password: string, new_password: string) => call<Account>('POST', '/api/v1/account/password', { bearer: keep.get('session'), body: { current_password, new_password } }),
  removeAuthenticator: (id: string) => call<Account>('DELETE', `/api/v1/account/authenticators/${encodeURIComponent(id)}`, { bearer: keep.get('session') }),
  newBackupCodes: () => call<{ codes: string[]; account: Account }>('POST', '/api/v1/account/authenticators/backup_codes', { bearer: keep.get('session') }),
  revokeService: (clientId: string) => call<Account>('DELETE', `/api/v1/account/connected_services/${encodeURIComponent(clientId)}`, { bearer: keep.get('session') }),
  forgetDevices: async () => {
    keep.set('device', null);
    return call<Account>('DELETE', '/api/v1/account/remembered_devices', { bearer: keep.get('session') });
  },
  signOut: async () => {
    const bearer = keep.get('session');
    keep.set('session', null);
    if (bearer) await call('DELETE', '/api/v1/session', { bearer }).catch(() => undefined);
  },
  addAuthenticator: async () => remember(await call<Flow>('POST', '/api/v1/account/authenticators', { bearer: keep.get('session') })),
  inbox: () => call<Inbox>('GET', '/mock/inbox'),
};
