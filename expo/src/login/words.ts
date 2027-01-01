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
  page: { cancel: 'Cancel' },
  welcome: {
    noServer: 'This build has no server set.',
    restart: 'Sign in to start over.',
    withoutScan: 'Sign in without scanning.',
    useWallet: 'Use Apple Wallet',
    reconnect: 'Reconnect and sign in.',
    later: 'Sign in again later.',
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
    passkey: 'Sign in with a passkey',
    passkeyHint: 'Uses Face ID, your fingerprint or your screen lock.',
    digitalId: 'Continue with your digital ID',
    digitalIdApple: 'Continue with Apple Wallet',
    digitalIdGoogle: 'Continue with Google Wallet',
    orPassport: 'Scan your passport',
    explainer: 'New here? Your digital ID makes your account. No password.',
    provided: 'Login with America is a service provided by Login.gov, a part of the U.S. General Services Administration.',
    about: 'About this app on Login.gov',
    noPasskey: 'No passkey was used.',
    passkeyRefused: 'That passkey did not sign you in. Continue with your digital ID instead.',
    passkeyMissing: 'Sign-in with a passkey is not on yet. Continue with your digital ID.',
    digitalIdMissing: 'Starting with a digital ID is not on yet. Start on the website.',
    noPasskeyHere: 'This phone cannot use a passkey here. Continue with your digital ID.',
    closed: 'Sign in with a passkey or your digital ID.',
  },
  // The website's consent (`nds.idv_welcome.consent_html`, `forms.validation.required_checkbox`), asked before an ID.
  consent: {
    title: 'Before you share your ID',
    line: 'Login.gov uses it to make your account.',
    agree: 'By checking this box, you are letting Login.gov ask for, use, keep and share your personal information. We will use it to verify your identity.',
    privacy: 'Read about our privacy and security measures',
    missing: 'Please check this box to continue',
    submit: 'Continue',
    back: 'Back',
  },
  email: {
    confirmed: 'I confirmed my email',
  },
  ssn: {
    title: 'Your Social Security number',
    line: 'Login.gov checks it with the Social Security Administration, with the name and date of birth from your ID.',
    why: 'The number goes once, to Login.gov, and this app does not keep it.',
    label: 'Social Security number',
    hint: '9 digits',
    show: 'Show',
    showLabel: 'Show the number',
    hide: 'Hide',
    submit: 'Continue',
    later: 'Not now',
    short: 'Enter all 9 digits of your Social Security number.',
    sending: 'Checking',
    phone: 'Next, your phone number',
    refused: {
      ssn_invalid: 'That is not a Social Security number. Check it and try again.',
      ssn_no_match: 'The number did not match the name and date of birth on your ID. Check it, or verify another way on the website.',
    },
  },
  face: {
    title: 'Now your face',
    line: 'Login.gov compares it with the passport photo.',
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
    sent: 'Sent. Nothing saved here.',
    partial: 'The passport was read. Finish there.',
    passkeyMade: 'Passkey made. Confirm it in your browser.',
    passkeySaved: 'Passkey made. Next time, sign in with one tap.',
    signedIn: 'You’re in',
    created: 'Your account is ready',
    coldLine: 'Your digital ID was checked.',
    coldPasskey: 'Make a passkey so next time is one tap.',
    continue: 'Continue',
    verifyNow: 'Verify your identity',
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

const FOUND_EN = {
  entry: 'Find benefits',
  entryLong: 'Find benefits you may qualify for',
  noAccount: 'No account needed',
  entrySub: 'Federal benefits by life event',
  leadMore: 'Answer more questions to see what you may be eligible for.',
  leadNone: 'Nothing matched these answers. Try another life event.',
  title: 'Find benefits',
  private: 'Your answers stay on this phone.',
  events: 'Life events',
  count: '{} benefits',
  copied: 'USA.gov’s rules, copied {}.',
  notApplication: 'This is not an application. You apply with each agency.',
  back: 'Back',
  close: 'Close',
  done: 'Done',
  next: 'Next',
  results: 'Get your results',
  skip: 'Skip what you don’t know.',
  step: '{} of {}',
  stepSaid: 'Step {} of {}',
  month: 'Month',
  day: 'Day',
  year: 'Year',
  badDate: 'Enter a real date, like 01 19 2000.',
  passport: 'From your passport',
  again: 'Tap again to clear',
  potential: 'Your potential benefits',
  decides: 'Each agency decides who is eligible.',
  likely: 'Likely eligible',
  more: 'More information needed',
  not: 'Not eligible',
  mayBe: 'You may be eligible for these benefits.',
  mayBecome: 'You may become eligible if your answers change.',
  answerMore: 'Answer more questions to find out.',
  none: 'None',
  clear: 'Clear your answers',
  criteria: 'Key eligibility criteria',
  metOf: 'Met {} of {}',
  met: 'Met',
  unmet: 'Not met',
  open: 'Not answered',
  by: 'By {}',
  visit: 'Visit {}',
  inEnglish: '',
  browser: 'Opens in your browser.',
  unopened: 'The page did not open. Its address is below.',
} as const;

type Found = { [K in keyof typeof FOUND_EN]: string };

const FOUND_ES: Found = {
  entry: 'Buscar beneficios',
  entryLong: 'Buscar beneficios para los que podría calificar',
  noAccount: 'No necesita una cuenta',
  entrySub: 'Beneficios federales por etapa de la vida',
  leadMore: 'Responda más preguntas para ver para qué podría calificar.',
  leadNone: 'Nada coincide con estas respuestas. Pruebe otra etapa de la vida.',
  title: 'Buscar beneficios',
  private: 'Sus respuestas se quedan en este teléfono.',
  events: 'Etapas de la vida',
  count: '{} beneficios',
  copied: 'Reglas de USA.gov, copiadas el {}.',
  notApplication: 'Esto no es una solicitud. Presente su solicitud con cada agencia.',
  back: 'Volver',
  close: 'Cerrar',
  done: 'Listo',
  next: 'Siguiente',
  results: 'Obtenga sus resultados',
  skip: 'Omita lo que no sepa.',
  step: '{} de {}',
  stepSaid: 'Paso {} de {}',
  month: 'Mes',
  day: 'Día',
  year: 'Año',
  badDate: 'Escriba una fecha real, como 01 19 2000.',
  passport: 'De su pasaporte',
  again: 'Toque otra vez para borrar',
  potential: 'Sus beneficios potenciales',
  decides: 'Cada agencia decide quién es elegible.',
  likely: 'Probablemente elegible',
  more: 'Más información requerida',
  not: 'No elegible',
  mayBe: 'Podría calificar para estos beneficios.',
  mayBecome: 'Podría calificar si sus respuestas cambian.',
  answerMore: 'Responda más preguntas para saberlo.',
  none: 'Ninguno',
  clear: 'Borre sus respuestas',
  criteria: 'Criterios de elegibilidad',
  metOf: 'Cumple {} de {}',
  met: 'Cumple',
  unmet: 'No cumple',
  open: 'No respondió',
  by: '{}',
  visit: 'Visite {}',
  inEnglish: '(en inglés)',
  browser: 'Se abre en su navegador.',
  unopened: 'La página no se abrió. Su dirección está abajo.',
};

const FOUND: Record<string, Found> = { en: FOUND_EN, es: FOUND_ES };

export function found(tags: readonly string[] = preferred()): 'en' | 'es' {
  for (const tag of tags) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'en' || base === 'es') return base;
  }
  return 'en';
}

export const FOUND_IN = found();

export const B: Found = FOUND[FOUND_IN];

export const foundWords = (language: 'en' | 'es'): Found => FOUND[language];

export function fills(text: string, ...values: (string | number)[]): string {
  let at = 0;
  return text.replace(/\{\}/g, () => String(values[at++] ?? ''));
}

export function dated(iso: string, language: 'en' | 'es' = FOUND_IN): string {
  const [year, month, day] = iso.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(language === 'es' ? 'es-US' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)));
  } catch {
    return iso;
  }
}

/**
 * In-person verification by an agency's authorized employees (`verifierAgent`). `agent` is the employee's phone, `subject`
 * the phone of the person being verified. English only, like the rest of the production table.
 */
export const A = {
  entry: { agent: 'Verify someone in person', subject: 'Verify with an agency employee', subjectSub: 'Type the code they show you' },
  lapse: {
    back: 'Back to your account',
    training_expired: { sub: 'Your yearly training is out of date', title: 'Your training is out of date', line: 'You are tested on comparing faces every year. Ask your agency to record your new test.' },
    device_not_managed: { sub: 'Only on a phone your agency manages', title: 'Use your agency’s phone', line: 'You can verify people only on a phone your agency manages.' },
  },
  start: { title: 'Verify someone in person', line: 'For {}', go: 'Start', back: 'Back to your account' },
  consent: { title: 'Ask them to scan this', line: 'With the camera on their own phone, or they type the code in Login with America.', code: 'Code {}', waiting: 'Waiting for them to agree', cancel: 'Cancel', expired: 'The code ran out', expiredLine: 'Start again when they are ready.', again: 'Start again' },
  read: { title: 'Read their passport', line: 'Hold the top of your phone to the back cover of their passport.', go: 'Read the chip', goTest: 'Read the test chip', reading: 'Reading the chip', number: 'Passport number', born: 'Date of birth', expires: 'Date of expiry', date: 'YYMMDD', asPrinted: 'As printed', type: 'Type the details from the photo page.', refused: 'The chip was not accepted' },
  compare: { title: 'Is this them?', line: 'Look from the photo to the person in front of you.', chip: 'From the passport chip', person: 'The person in front of you', look: 'Look at their face, not a photo of it.', standIn: 'Browser harness: an invented face stands in for the chip’s photo.', noPhoto: 'This chip gave no photo. Stop, and ask them to verify another way.', box: 'The photo is the person in front of me, and I checked their passport in person.', boxFirst: 'Tick the box first, or stop if it is not them.', go: 'Confirm with your passkey', noPasskey: 'No passkey was used. Try again.' },
  flag: { open: 'Something’s wrong', title: 'Stop and report', line: 'This ends the check now. They are told only that it was cancelled.', go: 'Stop and report', back: 'Go back', reasons: { face_mismatch: 'The face does not match the photo', document_tampered: 'The passport looks altered', coercion_suspected: 'Someone may be pressuring them', impersonation_suspected: 'They may not be who they say', other: 'Something else' }, pick: 'Choose a reason first.', done: 'Stopped and reported', doneLine: 'The check has ended. Nothing was added to their account.' },
  waiting: { title: 'They finish on their phone', line: 'They type their Social Security number and phone number on their own phone, so you never see them.', stop: 'Cancel this check' },
  result: { verified: 'Identity verified', verifiedLine: 'Login.gov emailed them. They confirm their details on their own phone to finish.', failed: 'Not verified', failedLine: 'Nothing was added to their account. They can verify another way on the website.', ended: 'This check ended', next: 'Verify someone else', done: 'Done', checking: 'Checking their records', checkingLine: 'Login.gov is checking what they typed. This takes a moment.' },
  subject: {
    codeTitle: 'Enter their code',
    codeLine: 'The agency employee’s phone shows 8 letters and numbers.',
    codeLabel: 'Code',
    codeShort: 'Enter all 8 letters and numbers.',
    codeGo: 'Continue',
    askTitle: '{} asks to verify you',
    askLine: '{} checks your passport with you, at {}. You type your Social Security number on this phone, and they never see it.',
    agree: 'I agree',
    decline: 'No thanks',
    handTitle: 'Hand them your passport',
    handLine: 'They read its chip and compare its photo with you. This screen moves on when they are done.',
    detailsTitle: 'Now, on your phone',
    detailsLine: 'Login.gov checks these with your passport’s name and date of birth.',
    why: 'You type these here, not on their phone, so the employee never sees your number, phone or address. They go once, to Login.gov, and this app does not keep them.',
    ssn: 'Social Security number',
    ssnHint: '9 digits',
    show: 'Show',
    hide: 'Hide',
    showLabel: 'Show the number',
    phone: 'Phone number',
    phoneHint: 'A phone in your name',
    address1: 'Home address',
    address2: 'Apartment or unit (if any)',
    city: 'City',
    state: 'State',
    stateHint: '2 letters',
    zip: 'ZIP code',
    send: 'Send',
    sending: 'Sending',
    invalid: 'Check the fields marked and try again.',
    checkingTitle: 'Checking your records',
    checkingLine: 'This takes a moment. You can leave this screen: Login.gov emails you when it is done.',
    verified: 'Verified. Finish on this phone',
    verifiedLine: 'Login.gov emailed you. Confirm your details on your account to finish.',
    finish: 'Go to your account',
    failed: 'Not verified',
    failedLine: 'Nothing was added to your account. You can verify another way on the website.',
    stopped: 'This check was cancelled',
    stoppedLine: 'Nothing was added to your account.',
    signIn: 'Sign in first',
    signInLine: 'Sign in to your own Login.gov account on this phone, then enter the code.',
    back: 'Back to the start',
  },
  ended: {
    signedOut: 'You are signed out. Sign in again on this phone.',
    notAgent: 'You are not on an agency’s list of employees who verify people.',
    trainingExpired: 'Your training is out of date. Ask your agency to record your new test.',
    deviceNotManaged: 'You can verify people only on a phone your agency manages.',
    notFound: 'That code is not right, or it ran out.',
    expired: 'That code ran out.',
    cancelled: 'This check was cancelled.',
    rateLimited: 'Too many checks for now. Try again later.',
    agentInactive: 'The employee can no longer verify people. Verify another way on the website.',
    notReady: 'That step is not ready yet.',
  },
  refused: {
    self: 'You cannot verify yourself.',
    already_verified: 'This account is already verified.',
    nonce: 'That took too long. Read the chip again.',
    attestation: 'The server could not check that this is the real app on a real phone.',
    portrait_missing: 'The chip did not give its photo, so it cannot be compared.',
    mdl_unavailable: 'This server does not take a mobile ID in person yet.',
    passkey_failed: 'The passkey could not be checked. Try again.',
    user_verification_required: 'Use Face ID, your fingerprint or your screen lock with the passkey.',
    attestation_required: 'Tick the box first.',
    evidence_required: 'Read the passport first.',
    unknown: 'The server did not accept it. Start again.',
  },
} as const;

export const P = {
  entry: 'Alerts',
  entryOff: 'Off',
  entryOn: 'On',
  back: 'Back',
  close: 'Close',
  done: 'Done',
  ask: { title: 'Get sign-in alerts', line: 'Know when your account is used.', yes: 'Turn on alerts', no: 'Not now', get: ['What you get', 'An alert when your account is signed in to or changed.'], never: ['What an alert never shows', 'Your name, your email or which website. You unlock to see more.'] },
  phone: { title: 'Allow notifications?', line: 'Your phone asks this next.', yes: 'Allow', no: 'Don’t allow' },
  blocked: { title: 'Alerts are off', line: 'Notifications are turned off for Login with America in your phone’s Settings.', open: 'Open Settings', web: 'Allow notifications for this phone in Settings, then come back.' },
  on: { title: 'Alerts', line: 'Choose what this phone tells you.', off: 'Turn off alerts', kinds: 'Tell me about' },
  kinds: {
    sign_in: ['Sign-ins', 'Someone signs in to your account.'],
    account_change: ['Account changes', 'A password, email or sign-in method changes.'],
  },
  previews: ['Show details', 'Alerts name the website signed in to. Anyone who sees your screen can read them.'],
  failed: 'That did not save. Try again.',
  lock: { title: 'Unlock to see it', line: 'Unlock your phone to see what happened.', open: 'Unlock', reason: 'Unlock Login with America', failed: 'That did not unlock. Try again.' },
  list: { title: 'Account activity', sub: 'Sign-ins and changes', line: 'From Login.gov, newest first.', none: 'Nothing new', noneLine: 'No account activity to show.', methods: 'Review sign-in methods', notYou: 'Not you? Change your password on the website.', again: 'Try again', signIn: 'Sign in', over: 'Sign in to see it', overLine: 'You were signed out to keep you safe.' },
  banner: 'Tap to open',
  channels: { security: ['Sign-ins', 'A new sign-in to your account'], account: ['Account changes', 'A change to your password, email or sign-in methods'] },
} as const;

export function timed(iso: string, now: number = Date.now()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const minutes = Math.max(0, Math.round((now - then.getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} hr ago`;
  return then.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
