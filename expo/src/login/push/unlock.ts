import * as LocalAuthentication from 'expo-local-authentication';

export const unlocks = true;

export async function unlock(reason: string): Promise<boolean> {
  try {
    if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return true;
    return (await LocalAuthentication.authenticateAsync({ promptMessage: reason, disableDeviceFallback: false })).success;
  } catch {
    return false;
  }
}
