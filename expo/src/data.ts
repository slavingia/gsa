// The sample people and cards the prototype can show. Every name and record here is made up.
import { sample } from './proof/utah.json';
import { C } from './theme';

export type CardId = 'passport' | 'license' | 'family' | 'veteran' | 'employee' | 'cac' | 'parks' | 'refund';

export function moved(list: CardId[], from: number, to: number) {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export type CardDef = {
  title: string;
  issuer: string;
  /** Who issues it, as it reads after "from" or "asking". */
  from: string;
  bg: string;
  titleColor: string;
  issuerColor: string;
  /** Screen that opens when the card is tapped or carried out of the pocket. */
  href: `/${CardId}`;
  /** The face of the card, seen when it is out of the pocket: who holds it and a row of details. */
  face: { label: string; fields: [string, string][]; labelColor: string; ink?: boolean };
};

export const CARDS: Record<CardId, CardDef> = {
  passport: {
    title: 'U.S. Passport',
    issuer: 'Department of State',
    from: 'the State Department',
    bg: C.navy,
    titleColor: '#EBD9A7',
    issuerColor: '#B9C4DA',
    href: '/passport',
    face: { label: 'Held by', fields: [['Issued by', 'State'], ['Type', 'Book'], ['Valid thru', '03 / 2033']], labelColor: '#B9C4DA' },
  },
  license: {
    title: 'Driver’s license',
    issuer: 'State DMV',
    from: 'the State DMV',
    bg: C.silver,
    titleColor: C.ink,
    issuerColor: '#4A5568',
    href: '/license',
    face: { label: 'Held by', fields: [['Issued by', 'State DMV'], ['Class', 'D'], ['Valid thru', '06 / 2030']], labelColor: '#4A5568', ink: true },
  },
  family: {
    title: 'Family',
    issuer: '2 children',
    from: 'Social Security',
    bg: C.cardRed,
    titleColor: '#FFFFFF',
    issuerColor: '#FFE7E9',
    href: '/family',
    face: { label: 'Parent', fields: [['Children', '2'], ['Source', 'SSA'], ['Checked', 'Dec 2026']], labelColor: '#FFE7E9' },
  },
  veteran: {
    title: 'Veteran',
    issuer: 'Department of Veterans Affairs',
    from: 'VA',
    bg: C.cardGreen,
    titleColor: '#FFFFFF',
    issuerColor: '#E5F5EB',
    href: '/veteran',
    face: { label: 'Held by', fields: [['Verified by', 'VA'], ['Checked', 'Dec 2026'], ['Shown as', 'Yes or no']], labelColor: '#E5F5EB' },
  },
  employee: {
    title: 'Federal employee',
    issuer: 'Internal Revenue Service',
    from: 'the IRS',
    bg: C.cardTeal,
    titleColor: '#FFFFFF',
    issuerColor: '#E0F4F6',
    href: '/employee',
    face: { label: 'Held by', fields: [['Agency', 'IRS'], ['Verified by', 'Treasury'], ['Valid thru', '09 / 2029']], labelColor: '#E0F4F6' },
  },
  cac: {
    title: 'Common Access Card',
    issuer: 'Department of Defense',
    from: 'DoD',
    bg: C.cardKhaki,
    titleColor: '#FFFFFF',
    issuerColor: '#FFF5DF',
    href: '/cac',
    face: { label: 'Held by', fields: [['Branch', 'Army'], ['Verified by', 'DoD'], ['Valid thru', '08 / 2028']], labelColor: '#FFF5DF' },
  },
  refund: {
    title: 'Tax refund',
    issuer: 'IRS',
    from: 'the IRS',
    bg: C.cardPlum,
    titleColor: '#FFFFFF',
    issuerColor: '#F3E9FF',
    href: '/refund',
    face: { label: 'Verified payee', fields: [['Verified by', 'Login.gov'], ['Assurance', 'IAL2']], labelColor: '#F3E9FF' },
  },
  // A card the wallet finds for you: the Park Service gives veterans and service members a free pass.
  // What kind it is depends on the person, so the store fills in the row of details.
  parks: {
    title: 'National parks pass',
    issuer: 'National Park Service',
    from: 'the Park Service',
    bg: C.cardRust,
    titleColor: '#FFFFFF',
    issuerColor: '#FFF0E2',
    href: '/parks',
    face: { label: 'Held by', fields: [['Kind', 'Military'], ['Admits', 'One car'], ['Valid thru', 'No end']], labelColor: '#FFF0E2' },
  },
};

/** Every card there is, in the order they are drawn. A person holds some of them. */
export const ALL_CARDS = Object.keys(CARDS) as CardId[];

export type LogIcon = 'calc' | 'heart' | 'health' | 'bank' | 'building' | 'person' | 'plane' | 'qr' | 'id' | 'doc' | 'wallet';

/** A child on the Family card. Each has a Social Security card; some have a Trump Account to claim or manage. */
export type Child = { name: string; first: string; age: number; born: string; trump?: 'active' | 'claim' };

/** Something an agency or app is asking this person for. Each has its own screen. */
export type AskId = 'irs' | 'claim' | 'ktn' | 'rental' | 'trip' | 'tax';
export type Ask = { id: AskId; icon: LogIcon; title: string; sub: string; meta: string };

/** The free parks pass this person can be given, and the fact that earns it. */
export type Pass = { kind: string; short: string; thru: string; why: string; proof: string; from: string };

export type Delegate = { name: string; agency: string; can: string[]; until: string };

export type LogEntry = {
  id: string;
  icon: LogIcon;
  title: string;
  what: string;
  meta: string;
  status: 'Active' | 'Shared' | 'Declined' | 'Expired' | 'Ended' | 'Deposited' | 'Verified';
  copy?: Copyable;
  delegate?: Delegate;
  request?: AskId;
};

export type PersonaId = 'jordan' | 'casey';

export type Bank = { name: string; instant: boolean; mark?: number };

const chase: Bank = { name: 'Chase', instant: true, mark: require('../assets/banks/chase.png') };
const wellsFargo: Bank = { name: 'Wells Fargo', instant: true, mark: require('../assets/banks/wells-fargo.png') };
const larkspur: Bank = { name: 'Larkspur Row Bank', instant: false };

export type BankAccount = {
  bank: Bank;
  kind: 'Checking' | 'Savings';
  mask: `•••• ${string}`;
};

export const accountLabel = (account: BankAccount) => `${account.kind} ${account.mask}`;

export const displayDate = (iso: string) => [iso.slice(5, 7), iso.slice(8, 10), iso.slice(0, 4)].join('/');

export type Persona = {
  arrival: { code: string; city: string; goods: string };
  license: { category: string; agency: string; issuer: string; number: string; expires: string };
  id: PersonaId;
  name: string;
  first: string;
  initials: string;
  /** One line that says who this sample person is. */
  about: string;
  /** A sample date of birth, for the few screens that show one. */
  born: string;
  /** Cards tucked in the pocket, back to front. */
  cards: CardId[];
  refund: { amount: `$${string}`; accounts: BankAccount[] };
  /** Children already on the Family card, and the sample child that "Add a child" adds. */
  children: Child[];
  nextChild: Child;
  /** Open requests waiting for an answer. */
  asks: Ask[];
  /** The pass that "Check for cards" finds. */
  pass: Pass;
  /**
   * The facts behind the Verified person card. An ID goes out of date: people move and change their names.
   * The wallet keeps what the ID says apart from what is true now, so nobody has to retype an old address to pass a check.
   */
  identity: {
    /** A name still printed on an ID after a legal name change. */
    oldName?: { name: string; where: string };
    idAddress: string;
    currentAddress: string;
    /** Sample addresses to move to. The prototype offers these instead of asking anyone to type one. */
    moves: string[];
  };
  delegation: {
    /** Where a delegate would act for this person. An example, not a claim about that agency. */
    agency: string;
    can: string[];
    people: { name: string; sub: string; icon: 'spouse' | 'heart' | 'person' }[];
    /** People this person acts for, besides their own children. */
    actFor: { shareId: string; title: string; sub: string }[];
  };
  log: LogEntry[];
};

export function cardholder(id: CardId, person: Persona) {
  return id === 'license' ? person.identity.oldName?.name ?? person.name : person.name;
}

const irs: Ask = { id: 'irs', icon: 'building', title: 'IRS online account', sub: 'Asks to confirm your identity for sign-in.', meta: 'Login.gov · one sign-in, today' };

export const PERSONAS: Record<PersonaId, Persona> = {
  jordan: {
    id: 'jordan',
    arrival: { code: 'SLC', city: 'Salt Lake City', goods: 'One book for $18 · personal use' },
    name: `${sample.fields.given_name} ${sample.fields.family_name}`,
    license: { category: 'D', agency: 'Utah Driver License Division', issuer: 'Utah DLD', number: sample.fields.document_number, expires: displayDate(sample.fields.expiry_date) },
    first: 'Jordan',
    initials: 'JR',
    about: 'Parent, veteran, IRS employee',
    born: displayDate(sample.fields.birth_date),
    cards: ['passport', 'license', 'family', 'veteran', 'employee', 'refund'],
    refund: {
      amount: '$1,284',
      accounts: [
        { bank: chase, kind: 'Checking', mask: '•••• 0148' },
        { bank: wellsFargo, kind: 'Savings', mask: '•••• 0726' },
        { bank: larkspur, kind: 'Checking', mask: '•••• 0392' },
      ],
    },
    children: [
      { name: 'Sam Rivera', first: 'Sam', age: 9, born: '08/30/2017', trump: 'active' },
      { name: 'Mia Rivera', first: 'Mia', age: 1, born: '05/14/2025', trump: 'claim' },
    ],
    nextChild: { name: 'Leo Rivera', first: 'Leo', age: 6, born: '03/09/2020' },
    asks: [
      irs,
      { id: 'claim', icon: 'bank', title: 'Trump Accounts', sub: 'Asks who can manage Mia’s account.', meta: 'Treasury · one time, today' },
      { id: 'tax', icon: 'calc', title: 'Tax preparer app', sub: 'Asks for records to file your return.', meta: 'IRS · ends Apr 15, 2027' },
      { id: 'rental', icon: 'id', title: 'Car rental app', sub: 'Asks if you may drive.', meta: 'Utah DLD · this rental, today' },
    ],
    pass: { kind: 'Military Lifetime Pass', short: 'Lifetime', thru: 'No end', why: 'Free for life for veterans', proof: 'Veteran status, yes or no', from: 'VA' },
    identity: { idAddress: '12 Sample St, Provo, UT', currentAddress: '34 Example Ave, Ogden, UT', moves: ['90 Sample Blvd, Logan, UT', '21 Example Ln, Sandy, UT'] },
    delegation: {
      agency: 'VA',
      can: ['Appointments and messages', 'Prescription refills', 'Claims and benefits', 'Health records'],
      people: [
        { name: 'Alex Rivera', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Morgan Lee', sub: 'Caregiver · verified person', icon: 'heart' },
      ],
      actFor: [{ shareId: 'medicare', title: 'Elena Rivera', sub: 'Your mother · Medicare.gov' }],
    },
    log: [
      { id: 'medicare', icon: 'heart', title: 'Medicare.gov', what: 'Caregiver link to a parent', meta: 'SSA · renews Nov 18, 2027', status: 'Active' },
      { id: 'health', icon: 'health', title: 'HealthCare.gov', what: 'Household income and size', meta: 'IRS · one-time, Dec 2', status: 'Shared' },
      { id: 'lender', icon: 'bank', title: 'Mortgage lender', what: 'Three years of returns', meta: 'IRS · Nov 24', status: 'Declined' },
      { id: 'state', icon: 'building', title: 'State tax agency', what: 'Verified person, address', meta: 'GSA · ended Oct 9', status: 'Expired' },
    ],
  },
  casey: {
    id: 'casey',
    arrival: { code: 'CLT', city: 'Charlotte', goods: 'One scarf for $32 · a gift' },
    name: 'Casey Morgan',
    license: { category: 'C', agency: 'North Carolina Division of Motor Vehicles', issuer: 'NCDMV', number: 'NC-0X2-8Q6', expires: '06/30/2030' },
    first: 'Casey',
    initials: 'CM',
    about: 'Army sergeant who flies with a CAC',
    born: '09/03/1996',
    cards: ['passport', 'license', 'cac', 'refund'],
    refund: {
      amount: '$640',
      accounts: [
        { bank: wellsFargo, kind: 'Checking', mask: '•••• 0613' },
        { bank: chase, kind: 'Savings', mask: '•••• 0284' },
        { bank: larkspur, kind: 'Savings', mask: '•••• 0951' },
      ],
    },
    children: [],
    nextChild: { name: 'Avery Morgan', first: 'Avery', age: 3, born: '07/21/2023' },
    asks: [
      irs,
      { id: 'ktn', icon: 'plane', title: 'Airline app', sub: 'Asks for your traveler number.', meta: 'DoD · this booking, today' },
      { id: 'trip', icon: 'doc', title: 'Airline check-in', sub: 'Asks for your passport details.', meta: 'State · this flight, today' },
    ],
    pass: { kind: 'Military Annual Pass', short: 'Annual', thru: '12 / 2027', why: 'Free each year for service members', proof: 'Active duty, yes or no', from: 'DoD' },
    identity: {
      oldName: { name: 'Casey Whitfield', where: 'On your license · changed in 2024' },
      idAddress: '56 Sample Rd, Cary, NC',
      currentAddress: '78 Example Ct, Fayetteville, NC',
      moves: ['15 Sample Way, Tacoma', '40 Example Dr, El Paso'],
    },
    delegation: {
      agency: 'TRICARE',
      can: ['Appointments and referrals', 'Prescription refills', 'Claims', 'Enrollment changes'],
      people: [
        { name: 'Riley Morgan', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Pat Morgan', sub: 'Parent · verified person', icon: 'person' },
      ],
      actFor: [],
    },
    log: [
      { id: 'dts', icon: 'plane', title: 'Defense Travel System', what: 'Known Traveler Number', meta: 'DoD · saved to your profile', status: 'Active' },
      { id: 'dmv', icon: 'building', title: 'NCDMV', what: 'Verified person, address', meta: 'GSA · one-time, Nov 3', status: 'Shared' },
      { id: 'lease', icon: 'bank', title: 'Apartment application', what: 'Proof of service, income', meta: 'DoD · Oct 12', status: 'Declined' },
    ],
  },
};

/** Colours of the card edges that peek above the pocket on inner screens. */
export function stackColors(order: CardId[]) {
  return [...order.map((c) => CARDS[c].bg), C.cardWhite];
}

/** "Sam, Mia and Leo": first names read as a list. */
export function listNames(names: string[]) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The wallets that come with a phone. A card here can be copied into one of them. */
export const PHONE_WALLETS = ['Apple Wallet', 'Google Wallet', 'Samsung Wallet'] as const;
export type PhoneWallet = (typeof PHONE_WALLETS)[number];

export type Copyable = Exclude<CardId, 'family' | 'refund'> | 'person';
export const isCopyable = (id: unknown): id is Copyable => id === 'person' || (typeof id === 'string' && id !== 'family' && id !== 'refund' && Object.hasOwn(CARDS, id));

/** "1 child", "3 children". */
export const childCount = (n: number) => (n === 1 ? '1 child' : `${n} children`);

/** How many cards a parent holds for their children. */
export const heldFor = (children: Child[], claimed: boolean) => children.reduce((n, child) => n + 1 + Number(child.trump === 'active' || (child.trump === 'claim' && claimed)), 0);
