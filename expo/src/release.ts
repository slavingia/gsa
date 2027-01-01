// The guards a store build keeps. The release scripts (scripts/release-ios.sh and release-android.sh) set
// LOGIN_RELEASE=1; app.config.ts then calls this, so a build for the stores stops when it is missing what GSA has to
// supply, when it still carries the personal placeholder identifier, or when a local, trial or liveness-test switch is
// on. A developer's own build (no LOGIN_RELEASE) is not held to any of it.
type Env = Record<string, string | undefined>;

const REQUIRED = ['EXPO_PUBLIC_LOGIN_SERVER', 'LOGIN_LINK_DOMAIN', 'LOGIN_BUNDLE_ID', 'LOGIN_ANDROID_PACKAGE'];
const FORBIDDEN = ['LOGIN_ALLOW_LOCAL', 'EXPO_PUBLIC_LOGIN_ALLOW_LOCAL', 'LOGIN_TRIAL', 'EXPO_PUBLIC_LOGIN_TRIAL', 'LOGIN_FACE_LIVENESS', 'EXPO_PUBLIC_LOGIN_FACE_LIVENESS'];

export function checkRelease(env: Env, placeholder: string) {
  if (env.LOGIN_RELEASE !== '1') return;
  if (env.APP_PROFILE !== 'production' || env.EXPO_PUBLIC_APP_PROFILE !== 'production') throw new Error('A release build is the production profile: set APP_PROFILE and EXPO_PUBLIC_APP_PROFILE to production.');
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length) throw new Error(`A release build needs ${missing.join(', ')} in its environment.`);
  if (!/^https:\/\/[^/\s]+/.test(env.EXPO_PUBLIC_LOGIN_SERVER ?? '')) throw new Error('A release build needs EXPO_PUBLIC_LOGIN_SERVER to be an https address.');
  if ([env.LOGIN_BUNDLE_ID, env.LOGIN_ANDROID_PACKAGE].includes(placeholder)) throw new Error('A release build cannot use the placeholder identifier.');
  if (FORBIDDEN.some((key) => env[key])) throw new Error('A release build cannot be a local, trial or liveness-test build.');
  if (env.EXPO_PUBLIC_LOGIN_VERIFIER_AGENT) throw new Error('A release build cannot turn on verifier agents until the pilot is agreed.');
  if (env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS) throw new Error('A release build cannot turn on Forms until Login.gov carries them and an agency has agreed.');
  if (env.LOGIN_BUILD !== undefined && !/^[1-9][0-9]*$/.test(env.LOGIN_BUILD)) throw new Error('LOGIN_BUILD must be a positive whole number.');
}
