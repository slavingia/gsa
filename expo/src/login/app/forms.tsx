import { Redirect } from 'expo-router';

/** What someone has sent to agencies, and what came back (`hostedForms`). Kept out of the store build as form.tsx is. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Real = process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' ? (require('../forms/list') as typeof import('../forms/list')).default : null;

export default function Forms() {
  return Real ? <Real /> : <Redirect href="/" />;
}
