export type Profile = 'concept' | 'production';

export const FLAGS = {
  appHandoff: { concept: false, production: true },
  passportChip: { concept: true, production: true },
  deviceAttestation: { concept: false, production: true },
  boundActiveAuthentication: { concept: false, production: true },
  walletId: { concept: false, production: true },
  mrzCamera: { concept: false, production: true },
  selfie: { concept: false, production: false },
  passportSelfie: { concept: false, production: true },
  faceLiveness: { concept: false, production: process.env.EXPO_PUBLIC_LOGIN_FACE_LIVENESS === 'rekognition' },
  passkey: { concept: false, production: true },
  digitalIdSignIn: { concept: false, production: true },
  digitalIal2: { concept: false, production: true },
  emailSignIn: { concept: true, production: false },
  emailSignUp: { concept: true, production: false },
  accountManagement: { concept: true, production: false },
  formsClient: { concept: false, production: true },
  benefitFinder: { concept: false, production: false },
  accountAlerts: { concept: false, production: true },
  deviceKey: { concept: false, production: false },
  wallet: { concept: true, production: false },
  credentials: { concept: true, production: false },
  records: { concept: true, production: false },
  sharing: { concept: true, production: false },
  family: { concept: true, production: false },
  benefitReview: { concept: true, production: false },
  incomeProof: { concept: true, production: false },
  notifications: { concept: true, production: false },
  readers: { concept: true, production: false },
  personaChooser: { concept: true, production: false },
  scenarios: { concept: true, production: false },
  handoffDemo: { concept: true, production: false },
  sampleAccounts: { concept: true, production: false },
  sampleChip: { concept: true, production: false },
  deepLinks: { concept: true, production: false },
  lifeEvents: { concept: true, production: false },
  federalCards: { concept: false, production: false },
  verifySomeone: { concept: false, production: false },
  yourProofs: { concept: false, production: false },
  sealedFacts: { concept: false, production: false },
  returnAlert: { concept: false, production: false },
  americaFont: { concept: false, production: false },
  computerSignIn: { concept: false, production: false },
  satellites: { concept: false, production: false },
  launch: { concept: false, production: false },
  shootingStars: { concept: false, production: false },
  betweenJobs: { concept: false, production: false },
  medicaidPassport: { concept: false, production: false },
  typedForms: { concept: false, production: false },
  accountClaim: { concept: false, production: false },
  askUsai: { concept: false, production: false },
  taxReturns: { concept: false, production: false },
  // Off in both. A developer's production build turns it on with EXPO_PUBLIC_LOGIN_VERIFIER_AGENT=1 (the browser
  // harness and its pictures); a store build cannot until the pilot is agreed (src/release.ts).
  verifierAgent: { concept: false, production: process.env.EXPO_PUBLIC_LOGIN_VERIFIER_AGENT === '1' },
  // The concept's is Utah's weekly claim. In production a developer's build turns it on with EXPO_PUBLIC_LOGIN_HOSTED_FORMS=1,
  // and a store build cannot until the server side exists and is agreed (src/release.ts). Off, none of it is in the bundle.
  hostedForms: { concept: true, production: process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' },
};

export type Flag = keyof typeof FLAGS;

export const PRODUCTION_ROUTES: Record<string, Flag> = {
  _layout: 'appHandoff',
  '+native-intent': 'appHandoff',
  '+not-found': 'appHandoff',
  index: 'appHandoff',
  passport: 'passportChip',
  ssn: 'digitalIal2',
  selfie: 'passportSelfie',
  done: 'appHandoff',
  page: 'formsClient',
  alerts: 'accountAlerts',
  notices: 'accountAlerts',
};

/**
 * Routes that are in the production folder but whose flag is off in the store build. The layout guards each with its
 * flag (`Stack.Protected`), and flags.test.ts holds that every one of them is off by default, so none of them ships on
 * by accident. When its flag turns on in production for good, a route moves up to PRODUCTION_ROUTES.
 */
export const PRODUCTION_PENDING: Record<string, Flag> = {
  agent: 'verifierAgent',
  'in-person': 'verifierAgent',
  form: 'hostedForms',
  forms: 'hostedForms',
};

export const PRODUCTION_MODULES = [
  'src/flags.ts',
  'src/theme.ts',
  'src/frame.ts',
  'src/login/app/',
  'src/login/benefits/',
  'src/login/push/',
  'src/login/account.ts',
  'src/login/android-passkey.ts',
  'src/login/appearance.ts',
  'src/login/acted.ts',
  'src/login/attested.ts',
  'src/login/code128.ts',
  'src/login/consent.tsx',
  'src/login/cover.tsx',
  'src/login/credential.ts',
  'src/login/diagnostics.ts',
  'src/login/failures.ts',
  'src/login/forms/',
  'src/login/riffle.ts',
  'src/login/book.tsx',
  'src/login/pages.ts',
  'src/login/passkey.ts',
  'src/login/render.tsx',
  'src/login/camera.tsx',
  'src/login/camera.web.tsx',
  'src/login/liveness.ts',
  'src/login/facelive.ts',
  'src/login/facelive.web.ts',
  'src/login/device.ts',
  'src/login/device.web.ts',
  'src/login/doors.ts',
  'src/login/handoff.ts',
  'src/login/hold.ts',
  'src/login/http.ts',
  'src/login/marks.tsx',
  'src/login/kept.ts',
  'src/login/kept.web.ts',
  'src/login/local.ts',
  'src/login/local.web.ts',
  'src/login/reader.ts',
  'src/login/reader.web.ts',
  'src/login/samples.tsx',
  'src/login/samples.web.tsx',
  'src/login/session.ts',
  'src/login/trial.ts',
  'src/login/ui.tsx',
  'src/login/wallet-button.tsx',
  'src/login/wallet-button.web.tsx',
  'src/login/wire.ts',
  'src/login/verifier/',
  'src/login/words.ts',
  'src/feel/',
  'src/hosted/graph.ts',
  'src/hosted/rules.ts',
  'src/hosted/schema.ts',
  'src/hosted/types.ts',
  'src/notify/envelope.ts',
  'src/chip/',
  'src/components/ui.tsx',
  'src/components/motion.tsx',
  'src/components/controls.tsx',
  'src/components/keys.ts',
  'src/components/chip-field.tsx',
  'src/components/stamp.tsx',
  'src/components/texture.tsx',
  'src/components/texture.web.tsx',
  'assets/sfx/',
  'assets/tex/',
  'assets/passport/',
  'assets/marks/america-white.png',
  'assets/marks/america-ink.png',
];

export const PRODUCTION_LATER = ['src/login/server.ts', 'src/login/later/'];

export const HARNESS_ONLY = ['src/login/credential.ts', 'src/login/samples.web.tsx'];

export const PRODUCTION_EXCLUDED = ['src/chip/index.ts', 'src/chip/emulator.ts', 'src/chip/sample.ts', 'src/chip/fixtures.ts'];

export const profileOf = (value: string | undefined): Profile => (value === 'production' ? 'production' : 'concept');

export const PROFILE: Profile = profileOf(process.env.EXPO_PUBLIC_APP_PROFILE);

export const on = (flag: Flag, profile: Profile = PROFILE) => FLAGS[flag][profile];
