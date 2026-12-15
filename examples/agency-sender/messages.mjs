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
