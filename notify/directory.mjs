export const AGENCIES = [
  {
    id: 'login',
    name: 'Login.gov',
    domains: ['login.gov'],
    templates: {
      'sign-in': { category: 'security', title: { en: 'A new sign-in to your account. Was this you?', es: 'Un nuevo inicio de sesión en su cuenta. ¿Fue usted?' } },
    },
  },
  {
    id: 'irs',
    name: 'IRS',
    domains: ['irs.gov'],
    templates: {
      'refund-update': { category: 'status', title: { en: 'An update about your refund', es: 'Una novedad sobre su reembolso' } },
      'letter-ready': { category: 'status', title: { en: 'A letter is ready to read', es: 'Hay una carta lista para leer' } },
      'payment-date': { category: 'action_required', receipt: true, title: { en: 'A date is coming up', es: 'Se acerca una fecha' } },
    },
  },
  {
    id: 'utah-dws',
    name: 'Utah DWS',
    domains: ['jobs.utah.gov', 'medicaid.utah.gov'],
    templates: {
      'review-due': { category: 'action_required', receipt: true, title: { en: 'A review is due soon', es: 'Pronto vence una revisión' } },
      'decision-ready': { category: 'status', title: { en: 'A decision is ready to read', es: 'Hay una decisión lista para leer' } },
    },
  },
  {
    id: 'state',
    name: 'State Department',
    domains: ['state.gov'],
    templates: {
      'application-update': { category: 'status', title: { en: 'An update on your application', es: 'Una novedad sobre su solicitud' } },
      'travel-reminder': { category: 'general', title: { en: 'A reminder before you travel', es: 'Un recordatorio antes de viajar' } },
    },
  },
  {
    id: 'ssa',
    name: 'Social Security',
    domains: ['ssa.gov'],
    templates: {
      'record-update': { category: 'status', title: { en: 'An update to your record', es: 'Una novedad en su registro' } },
      'statement-ready': { category: 'general', title: { en: 'Your yearly statement is ready', es: 'Su informe anual está listo' } },
    },
  },
  {
    id: 'va',
    name: 'VA',
    domains: ['va.gov'],
    templates: {
      'message-ready': { category: 'status', title: { en: 'A secure message is ready to read', es: 'Hay un mensaje seguro listo para leer' } },
      'appointment-soon': { category: 'action_required', receipt: true, title: { en: 'An appointment is coming up', es: 'Se acerca una cita' } },
    },
  },
];

export const ACCOUNTS = [
  { id: 'jordan', name: 'Jordan Rivera' },
  { id: 'casey', name: 'Casey Morgan' },
  { id: 'ana', name: 'Ana Lima' },
];

export const QUOTAS = { security: 20, action_required: 3, status: 6, general: 1 };

export const PLAINTEXT_FIELDS = ['body', 'title', 'text', 'message', 'subject', 'content', 'url', 'link'];

/**
 * Where each sender sits in Login.gov's own list of integrations: the issuer it signs in with and the agency whose
 * people share one identifier. Kept apart from AGENCIES, which the app copies.
 */
export const ISSUERS = {
  login: { issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:gsa:login-notify', agency: 'gsa' },
  irs: { issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:irs:online-account', agency: 'irs' },
  'utah-dws': { issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:utah-dws:mycase', agency: 'utah-dws' },
  state: { issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:state:passport-status', agency: 'state' },
  ssa: { issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:ssa:my-social-security', agency: 'ssa' },
  va: { issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:va:va-gov', agency: 'va' },
};

/**
 * Integrations Login.gov already has that have not turned notifications on. Any of them can, with the certificate
 * already on file. The apps are invented; a second IRS app shares the IRS's identifiers, as it would at Login.gov.
 */
export const INTEGRATIONS = [
  { id: 'irs-direct-pay', issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:irs:direct-pay', agency: 'irs', name: 'IRS Direct Pay', domains: ['irs.gov'] },
  { id: 'usajobs', issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:opm:usajobs', agency: 'opm', name: 'USAJOBS', domains: ['usajobs.gov'] },
  { id: 'sba-loans', issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:sba:loans', agency: 'sba', name: 'SBA Loans', domains: ['sba.gov'] },
];

/** Invented staff who would sign in to the console with Login.gov. A reviewer works at Login.gov. */
export const STAFF = [
  { id: 'morgan-ellis', name: 'Morgan Ellis', email: 'morgan.ellis@irs.example.gov', integrations: ['irs', 'irs-direct-pay'] },
  { id: 'priya-nair', name: 'Priya Nair', email: 'priya.nair@opm.example.gov', integrations: ['usajobs'] },
  { id: 'luis-ortega', name: 'Luis Ortega', email: 'luis.ortega@sba.example.gov', integrations: ['sba-loans'] },
  { id: 'dana-whitfield', name: 'Dana Whitfield', email: 'dana.whitfield@utah.example.gov', integrations: ['utah-dws'] },
  { id: 'renee-castillo', name: 'Renee Castillo', email: 'renee.castillo@ssa.example.gov', integrations: ['ssa'] },
  { id: 'theo-brandt', name: 'Theo Brandt', email: 'theo.brandt@va.example.gov', integrations: ['va'] },
  { id: 'sam-okafor', name: 'Sam Okafor', email: 'sam.okafor@login.example.gov', integrations: ['login'], reviewer: true },
];

/** What a service in trial mode may do before a reviewer at Login.gov lets it send to everyone. */
export const TRIAL = { recipients: 10, perDay: 50 };

export const LANGUAGES = ['en', 'es'];
