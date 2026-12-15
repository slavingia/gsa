export type Profile = 'concept' | 'production';

export const FLAGS = {
  signIn: { concept: true, production: true },
  createAccount: { concept: true, production: true },
  accountManagement: { concept: true, production: true },
  passportChip: { concept: true, production: true },
  deviceAttestation: { concept: false, production: true },
  deviceKey: { concept: false, production: true },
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
  _layout: 'signIn',
  '+native-intent': 'signIn',
  '+not-found': 'signIn',
  index: 'signIn',
  flow: 'signIn',
  account: 'accountManagement',
  device: 'deviceKey',
  passport: 'passportChip',
};

export const PRODUCTION_MODULES = [
  'src/flags.ts',
  'src/theme.ts',
  'src/frame.ts',
  'src/login/',
  'src/feel/',
  'src/chip/',
  'src/components/ui.tsx',
  'src/components/motion.tsx',
  'src/components/controls.tsx',
  'src/components/keys.ts',
  'src/components/focus.tsx',
  'src/components/focus.web.tsx',
  'src/components/chip-field.tsx',
  'src/idp/parts.tsx',
  'assets/sfx/',
];

export const PRODUCTION_EXCLUDED = ['src/chip/index.ts', 'src/chip/emulator.ts', 'src/chip/sample.ts', 'src/chip/fixtures.ts'];

export const profileOf = (value: string | undefined): Profile => (value === 'production' ? 'production' : 'concept');

export const PROFILE: Profile = profileOf(process.env.EXPO_PUBLIC_APP_PROFILE);

export const on = (flag: Flag, profile: Profile = PROFILE) => FLAGS[flag][profile];
