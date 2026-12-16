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
      question: { category: 'action_required', title: { en: 'A question for you', es: 'Una pregunta para usted' } },
      answer: { category: 'status', title: { en: 'An answer to your message', es: 'Una respuesta a su mensaje' } },
    },
  },
  {
    id: 'utah-dws',
    name: 'Utah DWS',
    domains: ['jobs.utah.gov', 'medicaid.utah.gov'],
    templates: {
      'review-due': { category: 'action_required', receipt: true, title: { en: 'A review is due soon', es: 'Pronto vence una revisión' } },
      'decision-ready': { category: 'status', title: { en: 'A decision is ready to read', es: 'Hay una decisión lista para leer' } },
      question: { category: 'action_required', title: { en: 'A question for you', es: 'Una pregunta para usted' } },
      answer: { category: 'status', title: { en: 'An answer to your message', es: 'Una respuesta a su mensaje' } },
    },
  },
  {
    id: 'state',
    name: 'State Department',
    domains: ['state.gov'],
    templates: {
      'application-update': { category: 'status', title: { en: 'An update on your application', es: 'Una novedad sobre su solicitud' } },
      'travel-reminder': { category: 'general', title: { en: 'A reminder before you travel', es: 'Un recordatorio antes de viajar' } },
      question: { category: 'action_required', title: { en: 'A question about your application', es: 'Una pregunta sobre su solicitud' } },
      answer: { category: 'status', title: { en: 'An answer to your message', es: 'Una respuesta a su mensaje' } },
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

export const THREADS = { waiting: 10, replyDays: 30, idleDays: 90 };

export const ROOM_LINE = { en: 'Wrote in a conversation with you', es: 'Escribió en una conversación con usted' };

export const ROOMS = { agencies: 4, open: 10, daily: 50, sealed: 16000, file: 1048576 + 16, files: 20 };

export const STATEMENTS = {
  income: {
    title: 'Income for a program application',
    fields: { tax_year: /^20\d\d$/, amount: /^\$[\d,]+(\.\d\d)?( to \$[\d,]+(\.\d\d)?)?$/, basis: /^.{1,120}$/, for: /^[a-z-]{2,32}$/, program: /^.{1,80}$/, expires: /^20\d\d-\d\d-\d\d$/ },
  },
};
