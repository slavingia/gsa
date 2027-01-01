import { Redirect } from 'expo-router';

/**
 * One agency's form (`hostedForms`, off in the store build). The screen is behind a `require` on the build's own
 * variable, so a build without it doesn't carry the screen, the form engine or the words (scripts/check-login-bundle.mjs).
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Real = process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' ? (require('../forms/fill') as typeof import('../forms/fill')).default : null;

export default function Form() {
  return Real ? <Real /> : <Redirect href="/" />;
}
