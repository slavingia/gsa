const VERIFY_ONLINE = 'Verify another way online.';
const VERIFY_ON_SITE = 'Verify on the website.';
const NEW_LINK = 'Get a new link online.';
const START_OVER = 'Start over on the website.';
const UNSUPPORTED_CHIP = 'The server cannot check this passport’s chip. Verify another way on the website.';

export const EN = {
  step: {
    opening: 'Opening the chip',
    details: 'Reading the details',
    photo: 'Reading the photo',
    signature: 'Reading the signature',
    copy: 'Checking it is not a copy',
    checking: 'Checking the signature',
  },
  passport: {
    ready: 'Getting ready',
    hold: 'Keep the phone still.',
    holdTest: 'Reading the test chip',
    sending: 'Sending',
    readingChip: 'Reading passport chip',
    chipRead: 'Chip read',
    lift: 'You can lift your phone',
    accepted: 'Chip accepted',
    camera: 'The camera reads two lines.',
    turnOn: 'Turn on camera',
    cameraOff: 'Camera is off. Type the details.',
    placePage: 'Rest the phone on the photo page.',
    tryPage: 'Try the photo page next.',
    tryBack: 'Try the back cover next.',
    openBack: 'An open passport at the back cover, with a phone resting on it',
    scanPage: 'Scan the photo page',
    fit: 'Frame both bottom lines.',
    slow: 'Type the details instead.',
    typeInstead: 'Type it instead',
    scan: 'Scan your passport',
    found: 'Found it',
    type: 'Use the photo page.',
    place: 'Rest the phone on the back cover.',
    booklet: 'A passport',
    open: 'An open passport at the photo page',
    framed: 'The two lines at the foot of the photo page are outlined.',
    reading: 'Reading your passport, {} percent',
    verified: 'Your passport, stamped',
    name: 'PASSPORT',
    country: 'United States of America',
    read: 'Read the chip',
    readTest: 'Read the test chip',
    number: 'Passport number',
    asPrinted: 'As printed',
    born: 'Date of birth',
    expires: 'Expiry date',
    date: 'YYMMDD',
    refused: 'Not accepted',
    noCopyCheck: 'No copy check. Use the site.',
    verify: VERIFY_ONLINE,
    update: 'Update the app to verify.',
    trial: 'Trial build. Nothing leaves this phone.',
  },
  welcome: {
    noServer: 'This build has no server set.',
    restart: 'Sign in to start over.',
    withoutScan: 'Sign in without scanning.',
    useWallet: 'Use Apple Wallet',
    reconnect: 'Reconnect and sign in.',
    later: 'Sign in again later.',
    phone: 'Browser harness: phone',
    wallet: 'Browser harness: wallet',
    tryAgain: 'No connection. Try again.',
    soon: 'Passport chip, Digital ID in Apple Wallet, and more coming soon.',
    newerApple: 'A wallet ID needs a newer iPhone or iOS.',
    newerAndroid: 'A wallet ID needs a newer Android phone.',
    account: 'For {}',
    signIn: 'Sign in',
    website: 'Start on the website',
    create: 'Create an account',
    inPerson: 'Verify in person instead',
    addId: 'Add an ID to {}',
    nothingShared: 'Nothing was shared.',
    notShared: '{} could not share an ID.',
  },
  face: {
    title: 'Now your face',
    line: 'The website compares it with the passport photo.',
    refused: 'Not matched',
    start: 'Start',
    skip: 'Finish without it',
    website: 'Finish on the website',
    cameraOff: 'Camera is off',
    noCamera: 'This phone has no camera to use.',
    allowCamera: 'Allow the camera in Settings to go on.',
    holdStill: 'Hold still',
    oval: 'Keep your face in the oval.',
    harness: 'Browser harness: an invented face, acted.',
    notSent: 'The picture could not be sent. Try again.',
    prompts: 'That did not follow the prompts. Try again.',
    vendor: 'This face check needs the website. Finish there.',
    left: 'Turn your head to the left',
    right: 'Turn your head to the right',
    straight: 'Look straight ahead',
  },
  done: {
    checked: 'Document checked',
    back: 'Return to your browser',
    acted: 'Acted. Nothing real was asked.',
    sent: 'Sent. Nothing saved here.',
    partial: 'The passport was read. Finish there.',
    passkeyMade: 'Passkey made. Confirm it in your browser.',
    faceId: 'Use Face ID next time',
    passkey: 'Use a passkey next time',
    notSaved: 'The passkey was not saved.',
    onward: 'Continue',
    iphone: 'iPhone',
    android: 'Android phone',
    harness: 'Browser harness',
  },
  next: {
    retry: 'Try again',
    check: 'Check details',
    back: 'Back to passport',
    website: 'Go to the website',
    settings: 'Open settings',
    update: 'Update',
  },
  failure: {
    wrong_key: ['The chip did not open', 'Check number and dates.'],
    moved: ['The passport moved', 'Hold still and try again.'],
    not_found: ['No passport found', 'Try the photo page next.'],
    unreadable: ['This chip can’t be read', VERIFY_ONLINE],
    busy: ['The reader is busy', 'Wait, then try again.'],
    no_reader: ['No chip reader', VERIFY_ONLINE],
    off: ['NFC is off', 'Turn on NFC in settings.'],
    stuck: ['Three reads failed', VERIFY_ONLINE],
    network: ['Can’t reach Login.gov', 'Reconnect, then go back.'],
    unavailable: ['Scanning unavailable', VERIFY_ON_SITE],
    update: ['Update required', VERIFY_ON_SITE],
  },
  linkFailure: {
    expired: ['Link expired', NEW_LINK],
    claimed: ['Link on another phone', NEW_LINK],
    used: ['Link already used', NEW_LINK],
    cancelled: ['Request cancelled', START_OVER],
    rate_limited: ['Too many tries', 'Go to the website later.'],
    server: ['Server error', START_OVER],
    left_origin: ['Redirect blocked', START_OVER],
  },
  chipRefusal: {
    attestation: 'App check failed',
    nonce: 'Scan timed out',
    clone_check: 'Copy check failed',
    copy_check_unavailable: 'Can’t use this passport',
    revocation_unavailable: 'Can’t check certificate',
    unsupported: 'Unsupported chip',
    unsupported_key: 'Unsupported chip key',
    active_authentication: 'Chip signature failed',
    data_group_hash: 'Chip data mismatch',
    signature: 'Signature check failed',
    untrusted: 'Unknown signer',
    expired_certificate: 'Certificate expired',
    revoked: 'Certificate revoked',
    mrz: 'Passport details invalid',
    expired_document: 'Passport expired',
    unsupported_document: 'Unsupported passport',
    data_group_missing: 'Chip data missing',
    malformed: 'Unreadable scan',
    portrait_missing: 'Passport photo missing',
    chip_read_missing: 'Chip read missing',
    unknown: 'Passport scan rejected',
  },
  ended: {
    expired: 'This link has expired. Go back to the website and ask for a new one.',
    claimed: 'This link was opened on another phone. Start again on the website.',
    used: 'This link was already used. Start again on the website.',
    cancelled: 'This request was cancelled on the website. Start again there.',
    rate_limited: 'Too many tries. Wait a while, then start again on the website.',
    server: 'The server could not take this request. Try again from the website.',
    left_origin: 'The server sent the app somewhere else, so it stopped.',
    network: 'No connection to the website. Check your signal and try again.',
    unavailable: 'Verifying in the app is not available right now. Verify on the website.',
    update: 'This version of the app can no longer verify. Update it, or verify on the website.',
  },
  refused: {
    attestation: 'The server could not check that this is the real app on a real phone.',
    nonce: 'That took too long. Open the link from the website again.',
    clone_check: 'The chip could not prove it is not a copy.',
    copy_check_unavailable: 'This passport’s chip has no check that it is not a copy, and the server does not accept that yet. Verify another way on the website.',
    revocation_unavailable: 'The server could not check whether this passport’s signer was withdrawn. Try later, or verify another way on the website.',
    unsupported: UNSUPPORTED_CHIP,
    unsupported_key: UNSUPPORTED_CHIP,
    active_authentication: 'The chip’s own signature did not hold. Try the read again.',
    data_group_hash: 'What the chip sent does not match its own signature.',
    signature: 'The signature in the chip does not hold.',
    untrusted: 'The server does not recognise who signed this passport.',
    expired_certificate: 'The certificate that signed this passport has expired.',
    revoked: 'The certificate that signed this passport was withdrawn.',
    mrz: 'The details in the chip do not add up.',
    expired_document: 'This passport has expired.',
    unsupported_document: 'The server does not take this kind of document. Today that means a U.S. passport.',
    data_group_missing: 'The chip did not give everything the server needs.',
    malformed: 'The server could not read what the app sent.',
    portrait_missing: 'The chip did not give the photo the server asked for.',
    chip_read_missing: 'The server needs the passport read as well.',
    digital_id: 'The server could not use the ID from your wallet.',
    selfie_no_match: 'The face did not match the passport photo.',
    selfie_not_live: 'The check could not tell this was a live face.',
    selfie_quality: 'The picture was not clear enough. Find better light.',
    selfie_malformed: 'The picture was too large to send.',
    selfie_unavailable: 'The website could not compare the picture just now.',
    selfie_liveness_unavailable: 'The website could not check that this was a live face.',
    passkey: 'The passkey could not be checked.',
    unknown: 'The server did not accept the passport read.',
  },
} as const;

type Words = typeof EN;

const TABLES: Record<string, Words> = { en: EN };

export function language(tags: readonly string[] = preferred()): string {
  for (const tag of tags) {
    const base = tag.toLowerCase().split('-')[0];
    if (TABLES[base]) return base;
  }
  return 'en';
}

function preferred(): string[] {
  try {
    return [new Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return ['en'];
  }
}

export const asked = (): string => {
  const [first] = preferred();
  return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(first) ? (first.toLowerCase().startsWith('en') ? first : `${first}, en;q=0.5`) : 'en';
};

export const fill = (text: string, value: string): string => text.replace('{}', value);

export const W: Words = TABLES[language()];
