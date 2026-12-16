export const MESSAGES = {
  irs: {
    'refund-update': { title: 'Your refund is ready to claim', text: 'We have a $1,284 refund for you. Tell us which account it should go to and we’ll send it.', action: { label: 'Choose an account', url: 'https://www.irs.gov/refunds' } },
    'letter-ready': { title: 'We updated your mailing address', text: 'A letter confirming your new address is in your online account. A paper copy is in the mail too.' },
    'payment-date': { title: 'Your next payment is due June 15', text: 'Your payment plan’s next $85 payment is due on June 15. Nothing changes if it is already scheduled.' },
  },
  'utah-dws': {
    'review-due': { title: 'Your family’s Medicaid review is due', text: 'Look over what we have and tell us if anything changed. Your coverage continues while we check. A paper form is in the mail too.', action: { label: 'Start the review', url: 'https://jobs.utah.gov/mycase/review' } },
    'decision-ready': { title: 'Your Review Complete Notice is ready', text: 'We finished your review. Read the notice in myCase. A paper copy is in the mail too.' },
  },
  state: {
    'application-update': { title: 'Your passport renewal was approved', text: 'Your new passport book is being printed. It will be mailed to the address on your application, and your old passport comes back separately.', action: { label: 'See your passport', url: 'https://travel.state.gov/passport' } },
    'travel-reminder': { title: 'Your passport expires in nine months', text: 'Some countries ask for six months of validity. Renewing by mail takes several weeks.' },
  },
};

export const OFF_SITE = { label: 'Confirm your details', url: 'https://irs-refunds.example.com/confirm' };

export const CONVERSATIONS = {
  state: {
    question: { title: 'One question before we mail your passport', text: 'Your application lists two addresses: 419 Flintleaf Ln in Provo and 68 Elkstone Dr in Ogden. Which one should we mail your new passport to?', choices: ['419 Flintleaf Ln, Provo', '68 Elkstone Dr, Ogden'] },
    answer: { title: 'Thanks, that’s all we needed', text: 'We’ll mail your new passport to the address you chose. It should arrive in about two weeks, and there is nothing else you need to do.' },
  },
  'utah-dws': {
    question: { title: 'One question about your review', text: 'Your review lists a job that ended in March. Has anyone in your household started a new job since then? A yes or no is enough.', choices: ['Yes', 'No'] },
    answer: { title: 'Thanks, that’s all we needed', text: 'We added your answer to your review. A paper notice with our decision is coming by mail too.' },
  },
  irs: {
    question: { title: 'One question about your mailing address', text: 'A letter we mailed you came back. Is 68 Elkstone Dr in Ogden still the right address for paper mail?', choices: ['Yes, it is', 'No, I moved'] },
    answer: { title: 'Thanks, that’s all we needed', text: 'We’ll keep that address on file. Nothing else is needed from you.' },
  },
};

export const GROUP = {
  offer: { title: 'Proof of income for a program', text: 'If a program you are applying to asks for proof of income, you can add that agency to this conversation. We will send you a signed statement of your 2025 income, and you decide whether to pass it on.' },
  income: { tax_year: '2025', amount: '$41,200 to $41,299', basis: 'Wages employers reported for you', program: 'Medicaid review', expires: '2027-03-31' },
  statementText: 'This is your 2025 income as employers reported it. Nothing goes to the other agency unless you pass it on.',
  letterText: 'The same statement as a letter you can keep.',
  letter: (name) => ['Income statement (invented sample)', `For: ${name}`, 'Tax year: 2025', 'Income: $41,200 to $41,299', 'Basis: wages employers reported', 'Made for one program application. Sample data, not a real record.'],
  accepted: (signer, date) => `We received the income statement signed by ${signer} on ${date} and checked its signature. We are using it for your review. If anything else is needed we will ask here, and a paper notice is coming by mail too.`,
};
