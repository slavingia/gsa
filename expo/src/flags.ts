export type Profile = 'concept' | 'production';

export const FLAGS = {
  appHandoff: { concept: false, production: true },
  passportChip: { concept: true, production: true },
  deviceAttestation: { concept: false, production: true },
  boundActiveAuthentication: { concept: false, production: true },
  walletId: { concept: false, production: true },
  mrzCamera: { concept: false, production: true },
  selfie: { concept: false, production: true },
  passkey: { concept: false, production: true },
  signIn: { concept: true, production: true },
  createAccount: { concept: true, production: true },
  accountManagement: { concept: true, production: false },
  formsClient: { concept: false, production: true },
  benefitFinder: { concept: false, production: true },
  deviceKey: { concept: false, production: false },
  wallet: { concept: true, production: false },
  credentials: { concept: true, production: false },
  payments: { concept: true, production: false },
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
};

export type Flag = keyof typeof FLAGS;

export const PRODUCTION_ROUTES: Record<string, Flag> = {
  _layout: 'appHandoff',
  '+native-intent': 'appHandoff',
  '+not-found': 'appHandoff',
  index: 'appHandoff',
  passport: 'passportChip',
  done: 'appHandoff',
  selfie: 'selfie',
  page: 'formsClient',
  benefits: 'benefitFinder',
  'benefit-questions': 'benefitFinder',
  'benefit-results': 'benefitFinder',
  benefit: 'benefitFinder',
};

export const PRODUCTION_MODULES = [
  'src/flags.ts',
  'src/theme.ts',
  'src/frame.ts',
  'src/login/app/',
  'src/login/benefits/',
  'src/login/account.ts',
  'src/login/acted.ts',
  'src/login/attested.ts',
  'src/login/code128.ts',
  'src/login/cover.tsx',
  'src/login/credential.ts',
  'src/login/diagnostics.ts',
  'src/login/failures.ts',
  'src/login/riffle.ts',
  'src/login/book.tsx',
  'src/login/pages.ts',
  'src/login/passkey.ts',
  'src/login/render.tsx',
  'src/login/camera.tsx',
  'src/login/camera.web.tsx',
  'src/login/liveness.ts',
  'src/login/device.ts',
  'src/login/device.web.ts',
  'src/login/handoff.ts',
  'src/login/http.ts',
  'src/login/marks.tsx',
  'src/login/kept.ts',
  'src/login/kept.web.ts',
  'src/login/local.ts',
  'src/login/local.web.ts',
  'src/login/reader.ts',
  'src/login/reader.web.ts',
  'src/login/session.ts',
  'src/login/trial.ts',
  'src/login/ui.tsx',
  'src/login/wallet-button.tsx',
  'src/login/wallet-button.web.tsx',
  'src/login/wire.ts',
  'src/login/words.ts',
  'src/feel/',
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
  'assets/marks/ssa.png',
  'assets/marks/va.png',
  'assets/marks/irs.png',
  'assets/marks/state.png',
  'assets/marks/login-white.png',
];

export const PRODUCTION_LATER = ['src/login/server.ts', 'src/login/later/'];

export const HARNESS_ONLY = ['src/login/credential.ts'];

export const PRODUCTION_EXCLUDED = ['src/chip/index.ts', 'src/chip/emulator.ts', 'src/chip/sample.ts', 'src/chip/fixtures.ts'];

export const profileOf = (value: string | undefined): Profile => (value === 'production' ? 'production' : 'concept');

export const PROFILE: Profile = profileOf(process.env.EXPO_PUBLIC_APP_PROFILE);

export const on = (flag: Flag, profile: Profile = PROFILE) => FLAGS[flag][profile];
