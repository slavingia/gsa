export const AGENCIES = [
  {
    id: 'login',
    name: 'Login with America',
    domains: ['america.gov'],
    templates: {
      'sign-in': { category: 'security', title: { en: 'A new sign-in to your account. Was this you?', es: 'Un nuevo inicio de sesión en su cuenta. ¿Fue usted?' } },
    },
  },
  {
    id: 'irs',
    name: 'IRS',
    domains: ['irs.gov'],
    templates: {
      'return-filed': { category: 'security', title: { en: 'A return was filed in your name. Was this you?', es: 'Se presentó una declaración a su nombre. ¿Fue usted?' } },
      'refund-update': { category: 'status', title: { en: 'An update about your refund', es: 'Una novedad sobre su reembolso' } },
      'letter-ready': { category: 'status', replies: ['Please mail me a paper copy', 'Please call me about it'], title: { en: 'A letter is ready to read', es: 'Hay una carta lista para leer' } },
      'payment-date': { category: 'action_required', receipt: true, title: { en: 'A date is coming up', es: 'Se acerca una fecha' } },
      'documents-needed': { category: 'action_required', receipt: true, documents: true, replies: ['I will send it this week', 'Please mail me the form'], title: { en: 'The IRS needs something from you', es: 'El IRS necesita algo de usted' } },
      'documents-received': { category: 'status', title: { en: 'An update on what you sent', es: 'Una novedad sobre lo que envió' } },
    },
  },
  {
    id: 'utah-dws',
    name: 'Utah DWS',
    domains: ['jobs.utah.gov', 'medicaid.utah.gov'],
    templates: {
      'review-due': { category: 'action_required', receipt: true, replies: ['I will finish it this week', 'Please mail me the form', 'Please call me about it'], title: { en: 'A review is due soon', es: 'Pronto vence una revisión' } },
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
];

export const ACCOUNTS = [
  { id: 'jordan', name: 'Jordan Rivera' },
  { id: 'casey', name: 'Casey Morgan' },
  { id: 'ana', name: 'Ana Lima' },
];

export const QUOTAS = { security: 20, action_required: 3, status: 6, general: 1 };

export const PLAINTEXT_FIELDS = ['body', 'title', 'text', 'message', 'subject', 'content', 'url', 'link'];
