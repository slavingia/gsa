import { Platform } from 'react-native';

// How the phone checks it is you. An iPhone has Face ID, which the screens name. An Android phone may have a
// fingerprint reader, face unlock or both, and the system's own prompt shows whichever is set up, so the screens
// name both. The web acts an iPhone.
const android = Platform.OS === 'android';

/** The check by name, to sit in a sentence: "Use Face ID to continue". */
export const UNLOCK = android ? 'your fingerprint or face' : 'Face ID';
/** The check by name, at the start of a line or on a panel. */
export const UNLOCK_TITLE = android ? 'Fingerprint or face' : 'Face ID';
