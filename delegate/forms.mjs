// The forms each agency already uses to let one person act for another, written as templates.
// A sketch made from the public forms and their instructions. No agency has reviewed or agreed to any of it.
// `source` is where each template's lines come from. `left_out` is what the paper form does that this sketch does not.
// `said` is how an agency's name reads inside a sentence, and `record` is what it calls its own file.

const TAX_MATTERS = [
  { id: 'income', text: 'Income tax', form: '1040' },
  { id: 'employment', text: 'Employment tax', form: '941' },
  { id: 'civil-penalty', text: 'Civil penalty' },
];

const VA_ACTS = [
  { id: 'claims', text: 'Prepare, present and prosecute your claims for VA benefits' },
  { id: 'protected-records', text: 'See treatment records for drug abuse, alcoholism or alcohol abuse, HIV or sickle cell anemia', optional: true },
  { id: 'address', text: 'Change your address in VA records', optional: true },
];

export const AGENCIES = [
  {
    id: 'irs',
    name: 'IRS',
    said: 'the IRS',
    record: 'the Centralized Authorization File',
    forms: [
      {
        id: '2848',
        number: 'Form 2848',
        name: 'Power of Attorney and Declaration of Representative',
        does: 'represent',
        names: 'person',
        standing: true,
        designations: { attorney: 'Attorney', cpa: 'Certified public accountant', 'enrolled-agent': 'Enrolled agent', 'enrolled-actuary': 'Enrolled actuary', 'retirement-plan-agent': 'Enrolled retirement plan agent' },
        declares: true,
        records: true,
        signature: 'electronic',
        acts: [
          { id: 'inspect', text: 'See your tax information for the matters you choose' },
          { id: 'represent', text: 'Speak for you, and sign agreements, consents and waivers' },
          { id: 'disclose', text: 'Let the IRS share your information with others they name', optional: true },
          { id: 'substitute', text: 'Add or replace your representatives', optional: true },
          { id: 'provider', text: 'Get your records through an Intermediate Service Provider', optional: true },
        ],
        never: ['Cash a refund check, or send a refund to an account they control'],
        matters: TAX_MATTERS,
        periods: { future: 3 },
        pending: 120,
        replaces: 'matters',
        keep: true,
        source: ['https://www.irs.gov/instructions/i2848', 'https://www.irs.gov/tax-professionals/tax-pro-account', 'https://www.irs.gov/node/25746'],
        left_out: [
          'Signing a return (line 5a), which has conditions of its own',
          'Family members, officers and employees, whom the paper form also lets represent',
          'Specific uses the IRS does not record (line 4)',
          'Copies of notices to the representative',
          'Revoking only the overlapping matters: here an earlier appointment with any matter and year in common ends whole',
        ],
      },
      {
        id: '8821',
        number: 'Form 8821',
        name: 'Tax Information Authorization',
        does: 'inspect',
        names: 'person',
        standing: false,
        declares: false,
        records: true,
        signature: 'electronic',
        acts: [{ id: 'inspect', text: 'See your tax information for the matters you choose' }],
        never: ['Speak for you, sign for you or argue your position'],
        matters: TAX_MATTERS,
        periods: { future: 3 },
        pending: 120,
        replaces: 'matters',
        keep: true,
        source: ['https://www.irs.gov/instructions/i8821', 'https://www.irs.gov/tax-professionals/tax-pro-account', 'https://www.irs.gov/node/25746'],
        left_out: ['Naming a firm or other organization as the designee', 'Specific uses the IRS does not record (line 4)'],
      },
    ],
  },
  {
    id: 'va',
    name: 'VA',
    said: 'VA',
    record: 'the claims file',
    organizations: [{ id: 'cedarmere', name: 'Cedarmere Veterans Council' }],
    forms: [
      {
        id: '21-22',
        number: 'VA Form 21-22',
        name: 'Appointment of Veterans Service Organization as Claimant’s Representative',
        does: 'represent',
        names: 'organization',
        standing: true,
        designations: { 'vso-representative': 'Accredited representative of the organization' },
        declares: true,
        records: true,
        signature: 'electronic',
        acts: VA_ACTS,
        never: [],
        replaces: 'agency',
        source: ['https://www.va.gov/forms/21-22/', 'https://www.vba.va.gov/pubs/forms/vba-21-22-are.pdf', 'https://www.ecfr.gov/current/title-38/chapter-I/part-14/subject-group-ECFRe2d861683c66a39/section-14.631'],
        left_out: ['Leaving some of the four protected conditions out (item 20)', 'Appointing only one named person at the organization'],
      },
      {
        id: '21-22a',
        number: 'VA Form 21-22a',
        name: 'Appointment of Individual as Claimant’s Representative',
        does: 'represent',
        names: 'person',
        standing: true,
        designations: { attorney: 'Accredited attorney', 'claims-agent': 'Accredited claims agent' },
        declares: true,
        records: true,
        signature: 'electronic',
        acts: VA_ACTS,
        never: [],
        replaces: 'agency',
        source: ['https://www.va.gov/forms/21-22a/', 'https://www.vba.va.gov/pubs/forms/vba-21-22a-are.pdf', 'https://www.ecfr.gov/current/title-38/chapter-I/part-14/subject-group-ECFRe2d861683c66a39/section-14.631'],
        left_out: [
          'A person who is not accredited, whom VA lets help with one claim',
          'An attorney or agent limiting what they take on (item 24), and fee agreements',
          'Staff of an attorney or agent (item 19)',
        ],
      },
    ],
  },
  {
    id: 'co-revenue',
    name: 'Colorado Department of Revenue',
    said: 'the Colorado Department of Revenue',
    record: 'the account on file',
    forms: [
      {
        id: 'm-poa',
        number: 'M-POA',
        name: 'Multistate Power of Attorney Form',
        does: 'represent',
        names: 'person',
        standing: false,
        declares: false,
        records: true,
        signature: 'electronic',
        acts: [
          { id: 'inspect', text: 'Receive your confidential tax information', optional: true },
          { id: 'represent', text: 'Represent you before the department', optional: true },
          { id: 'sign', text: 'Sign documents for you', optional: true },
          { id: 'any', text: 'Do anything you could do yourself', optional: true },
        ],
        choose: 1,
        never: ['Receive your checks or cash, or endorse a government check'],
        replaces: 'form',
        source: ['https://mtc.gov/uniformity/universal-power-of-attorney/', 'https://tax.colorado.gov/sites/tax/files/documents/Multistate_POA_Instructions_2023.pdf'],
        left_out: ['Naming particular taxes and periods: here it covers all of them, as the form does when none are named', 'More than one representative on one form'],
      },
    ],
  },
  {
    id: 'utah-tax',
    name: 'Utah State Tax Commission',
    said: 'the Utah State Tax Commission',
    record: 'the account on file',
    forms: [
      {
        id: 'tc-737',
        number: 'TC-737',
        name: 'Power of Attorney and Declaration of Agent',
        does: 'represent',
        names: 'person',
        standing: false,
        declares: true,
        records: true,
        signature: 'notary',
        acts: [{ id: 'any', text: 'See your tax information and do anything you could do yourself' }],
        never: ['Receive your money, name another agent, or share your information with anyone but the Tax Commission'],
        replaces: 'agency',
        keep: true,
        source: ['https://files.tax.utah.gov/propertytax/form/tc-737.pdf', 'https://files.tax.utah.gov/tax/commission/releases/2026-05-26-release.pdf'],
        left_out: ['The boxes that take single acts away, and naming particular taxes and periods'],
      },
    ],
  },
  {
    id: 'ca-ftb',
    name: 'California Franchise Tax Board',
    said: 'the California Franchise Tax Board',
    record: 'the account on file',
    forms: [
      {
        id: '3520-pit',
        number: 'FTB 3520-PIT',
        name: 'Individual or Fiduciary Power of Attorney Declaration',
        does: 'represent',
        names: 'person',
        standing: false,
        declares: false,
        records: true,
        signature: 'ink',
        acts: [{ id: 'any', text: 'Receive your confidential information and represent you in all matters before the board' }],
        never: [],
        source: ['https://www.ftb.ca.gov/forms/misc/3520-pit-instructions.html', 'https://www.ftb.ca.gov/tax-pros/power-of-attorney/submit-a-power-of-attorney.html'],
        left_out: ['Everything past the signature rule: this template exists to show a form the service cannot complete'],
      },
    ],
  },
  {
    id: 'anytown',
    name: 'City of Anytown',
    said: 'the City of Anytown',
    invented: true,
    record: null,
    forms: [
      {
        id: 'helper',
        number: 'Helper form',
        name: 'Let someone handle your permits',
        does: 'represent',
        names: 'person',
        standing: false,
        declares: false,
        records: false,
        signature: 'electronic',
        acts: [
          { id: 'permits', text: 'Apply for and renew your permits' },
          { id: 'pay', text: 'See what you owe and pay it', optional: true },
        ],
        never: ['Change the name or address the city has for you'],
        terms: [90, 365, null],
        replaces: 'none',
        source: [],
        left_out: [],
      },
    ],
  },
];

export const ACCOUNTS = [
  { id: 'jordan', name: 'Jordan Rivera', verified: true },
  { id: 'casey', name: 'Casey Morgan', verified: true },
  { id: 'ana', name: 'Ana Lima', verified: true },
  { id: 'dana', name: 'Dana Cruz', verified: true },
  { id: 'robin', name: 'Robin Hale', verified: true },
  { id: 'alex', name: 'Alex Rivera', verified: true },
  { id: 'lee', name: 'Lee Park', verified: false },
];

// Whom the invented agencies list at the start of the demo. An agency sets this itself, by API.
export const STANDING = [
  { agency: 'irs', account: 'dana', forms: { 2848: 'enrolled-agent' } },
  { agency: 'va', account: 'robin', forms: { '21-22': 'vso-representative' }, organization: 'cedarmere' },
];

// What a signature must be before the agency takes the form, and what the service says when it cannot give one.
export const SIGNATURES = {
  notary: { code: 'needs_notary', says: 'takes this form only when a notary has witnessed the signature. This service does not notarize' },
  ink: { code: 'needs_ink', says: 'does not accept electronic signatures on this form. It has to be signed on paper' },
};

// Why an agency refuses to record an appointment, or ends one. A code, never a sentence of the agency's own.
export const REASONS = {
  refuse: {
    not_listed: 'The agency does not list this representative for this form',
    no_match: 'The agency could not match this to a person in its records',
    not_allowed: 'The agency’s rules do not allow this appointment',
    other: 'The agency did not record it',
  },
  end: {
    standing_ended: 'The agency no longer lists this representative',
    record_ended: 'The agency ended it in its own records',
    other: 'The agency ended it',
  },
};

// A request is choices from a form. These fields would let words through, so a request that has one is refused.
export const FREE_TEXT = ['note', 'notes', 'message', 'text', 'comment', 'description', 'memo', 'subject', 'body', 'title', 'reason_text', 'other'];

export const LIMITS = { open: 25, tries: 5, pending: 30, acting: 120, reports: 3 };

export const formOf = (agency, id) => AGENCIES.find((a) => a.id === agency)?.forms.find((f) => f.id === id);
