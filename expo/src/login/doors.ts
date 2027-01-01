import { on, type Profile } from '../flags';

/**
 * The ways into the app from the welcome, opened cold. In the store build they are a passkey and a digital ID (a wallet
 * ID, or a passport chip); the email and password forms are the concept's and stay behind `emailSignIn` and `emailSignUp`.
 */
export type Door = 'passkey' | 'digitalId' | 'emailSignIn' | 'emailSignUp';

export const EMAIL = { signIn: '/', signUp: '/sign_up/enter_email' } as const;

export function doors(profile?: Profile): Door[] {
  const open: Door[] = [];
  if (on('passkey', profile)) open.push('passkey');
  if (on('digitalIdSignIn', profile)) open.push('digitalId');
  if (on('emailSignIn', profile)) open.push('emailSignIn');
  if (on('emailSignIn', profile) && on('emailSignUp', profile)) open.push('emailSignUp');
  return open;
}

const SIGN_IN = [/^\/$/, /^\/sign_in(\/|$)/, /^\/users\/password(\/|$)/, /^\/forgot_password(\/|$)/, /^\/login\/two_factor\/(options|sms|voice|authenticator|backup_code|personal_key)(\/|$)/];
const SIGN_UP = [/^\/sign_up(\/|$)/];
const SCREENS: Record<string, 'in' | 'up'> = { sign_in: 'in', enter_email: 'up', verify_email: 'up', enter_password: 'up', totp: 'in', sms: 'in', backup_code: 'in', options: 'in' };

const pathOf = (target: string) => {
  try {
    return new URL(target, 'https://x.invalid/').pathname.replace(/(.)\/$/, '$1');
  } catch {
    return '/';
  }
};

/** True for a website path that leads to an email and password form the build does not offer. */
export function closed(target: string, profile?: Profile): boolean {
  const path = pathOf(target);
  if (!on('emailSignIn', profile) && SIGN_IN.some((test) => test.test(path))) return true;
  return !on('emailSignUp', profile) && SIGN_UP.some((test) => test.test(path));
}

/**
 * `/login/password` comes after sign-in, to open what was verified about the person. With a passkey to ask for, it is a page
 * like any other. With a password to ask for, it is one of the forms a build with no email sign-in does not offer.
 */
export function asksPassword(page: { path: string; forms: { fields: { type: string }[] }[] }, profile?: Profile): boolean {
  return pathOf(page.path) === '/login/password' && !on('emailSignIn', profile) && page.forms.some((form) => form.fields.some((field) => field.type === 'password'));
}

/** True for a page the server drew that is an email and password form the build does not offer. */
export function closedScreen(screen: string, profile?: Profile): boolean {
  const door = SCREENS[screen];
  if (door === 'in') return !on('emailSignIn', profile);
  if (door === 'up') return !on('emailSignUp', profile);
  return false;
}
