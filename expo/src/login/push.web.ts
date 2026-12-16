export const pushOn = false;

export const pushToken = async (): Promise<{ kind: 'apns' | 'fcm'; token: string } | null> => null;

export const onPushOpened = async (_open: (id: string) => void) => () => {};

export const faceCheck = async () => true;
