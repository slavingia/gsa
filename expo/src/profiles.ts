import type { Flag, Profile } from './flags';

export const PROFILES: Record<Profile, { name: string; routes: string; about: string }> = {
  concept: { name: 'Wallet concept', routes: './src/app', about: 'The clickable design concept. Sample people and sample data.' },
  production: { name: 'Login', routes: './src/login/app', about: 'Read a passport chip for the website, and hand the result back.' },
};

export const ABOUT: Record<Flag, string> = {
  appHandoff: 'Arrive from the website by a link that names a short-lived session, and hand the result back',
  formsClient: 'The client that drives the website’s own sign-in forms from the app',
  signIn: 'Sign in with an email address, a password and a second step',
  createAccount: 'Create an account and set up a second step',
  accountManagement: 'The account page, its sign-in methods and sign out',
  passportChip: 'Read a passport chip over NFC as identity evidence',
  deviceAttestation: 'The app proves it is the real app on a real phone',
  mrzCamera: 'The camera reads the two lines at the foot of the photo page, in place of typing them',
  selfie: 'After the chip read, a face picture goes to the server, which compares it with the chip’s photo',
  passkey: 'After verifying, the phone can make a passkey for the account',
  boundActiveAuthentication: 'The chip signs a challenge made from the server’s nonce, so the server can check the chip itself',
  walletId: 'Send an ID from the phone’s wallet along with the chip read, only where the server says it can check one',
  benefitFinder: 'Find federal benefits by life event with USA.gov’s published questions and rules, answered on the phone',
  deviceKey: 'A sign-in key that cannot leave this phone',
  wallet: 'The pocket, its tabs and the cards in it',
  credentials: 'Licenses, passes, federal IDs and the phone’s own wallet',
  payments: 'Payments from agencies and payee accounts',
  records: 'Agency records, comparisons and exports',
  sharing: 'Requests from agencies and apps, delegates and Activity',
  family: 'Children, marriage and their cards',
  benefitReview: 'The Medicaid and SNAP review',
  incomeProof: 'One answer about income, signed',
  notifications: 'Notices from agencies and the inbox',
  readers: 'Reading someone else’s mobile ID, federal card or license barcode',
  personaChooser: 'Choose a sample person',
  scenarios: 'Starts chosen by a link or a setting',
  handoffDemo: 'The acted hand-off from an agency page and the paired simulator flow',
  sampleAccounts: 'Invented accounts that fill themselves in, and the mock inbox',
  sampleChip: 'The emulated sample passport',
  deepLinks: 'Links from other apps that open a screen',
};
