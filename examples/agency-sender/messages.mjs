export const MESSAGES = {
  irs: {
    'refund-update': { title: 'Your refund is approved', text: 'We approved your $1,284 refund. We send it to the bank account on your return.', action: { label: 'Check your refund', url: 'https://www.irs.gov/refunds' } },
    'letter-ready': { title: 'We updated your mailing address', text: 'A letter confirming your new address is in your online account. A paper copy is in the mail too.' },
    'documents-needed': {
      title: 'We need two documents to finish your 2025 return',
      text: 'Your return lists an address and wages we haven’t matched yet. Send proof of your current address and a record of your 2025 wages, and sign once for both. Your return stays in process while we wait. You can also mail them with the letter we sent.',
      ask: {
        documents: [
          { id: 'address', label: 'Proof of your current address', hint: 'A recent record that shows where you live', from: ['usps', 'dmv'] },
          { id: 'wages', label: 'A record of your 2025 wages', hint: 'An earnings record or a Form W-2', from: ['ssa'] },
        ],
        statement: 'I declare that the documents I am sending are true copies, and that to the best of my knowledge the information in them is true, correct and complete.',
      },
    },
    'documents-received': { title: 'We received your documents', text: 'We received the two documents you sent and your signature, and attached them to your 2025 return. Most reviews finish within a few weeks. You don’t need to do anything else.' },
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
