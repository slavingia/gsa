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
    hold: 'Hold your passport to the phone',
    holdTest: 'Reading the test chip',
    sending: 'Sending',
    scanPage: 'Scan the photo page',
    fit: 'Fit the two lines at the bottom in the frame.',
    slow: 'Not finding them? Type three things instead.',
    typeInstead: 'Type it instead',
    scan: 'Scan your passport',
    found: 'Found it',
    harness: 'Browser harness: an emulated test chip.',
    type: 'Type three things from the photo page.',
    cover: 'Close the passport. Hold the phone on the cover.',
    read: 'Read the chip',
    readTest: 'Read the test chip',
    number: 'Passport number',
    asPrinted: 'As printed',
    born: 'Date of birth',
    expires: 'Expiry date',
    date: 'YYMMDD',
    refused: 'Not accepted',
    noCopyCheck: 'Can’t use this passport',
    trial: 'Trial build. Nothing leaves this phone.',
  },
  welcome: {
    noServer: 'This build has no server set.',
    openAgain: 'No connection. Open the link again.',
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
    follow: 'Follow the prompts',
    flash: 'The screen will flash colors.',
    liveHarness: 'Browser harness: the live check, acted.',
    liveFailed: 'The live check did not finish. Try again.',
    checkNotSent: 'The check could not be sent. Try again.',
    noAnswer: 'The website did not answer. Try again.',
  },
  faceRefused: {
    selfie_no_match: 'Not matched',
    selfie_not_live: 'Live check not passed',
    selfie_quality: 'Picture not clear',
    selfie_malformed: 'Picture not sent',
    selfie_unavailable: 'Can’t compare right now',
    selfie_liveness_unavailable: 'Can’t check right now',
  },
  done: {
    checked: 'Document checked',
    back: 'Return to your browser',
    acted: 'Acted. Nothing real was asked.',
    sent: 'Sent. Nothing is kept on this phone.',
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
    check: 'Check them',
    website: 'Go to the website',
    settings: 'Open settings',
    update: 'Update',
  },
  failure: {
    wrong_key: ['The chip did not open', 'Check the number and both dates.'],
    moved: ['The passport moved', 'Hold it still against the phone.'],
    not_found: ['No passport found', 'Hold the top of the phone to the photo page.'],
    unreadable: ['This chip can’t be read', 'Verify another way on the website.'],
    busy: ['The reader is busy', 'Wait a moment.'],
    no_reader: ['No chip reader', 'This phone can’t read a passport chip.'],
    off: ['NFC is off', 'Turn on NFC, then come back.'],
    stuck: ['Still not working', 'Verify another way on the website.'],
    network: ['Can’t reach Login.gov', 'Check your connection.'],
    unavailable: ['Not available right now', 'Verify on the website.'],
    update: ['Update Login', 'This version can no longer verify.'],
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
    unsupported: 'The server cannot check this passport’s chip. Verify another way on the website.',
    unsupported_key: 'The server cannot check this passport’s chip. Verify another way on the website.',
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

export type Words = typeof EN;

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
