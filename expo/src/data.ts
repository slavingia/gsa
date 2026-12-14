// The sample people and cards the prototype can show. Every name and record here is made up.
import { C } from './theme';

export type CardId = 'passport' | 'license' | 'family' | 'veteran' | 'employee' | 'cac' | 'parks' | 'itin';

export type CardDef = {
  title: string;
  issuer: string;
  /** Who issues it, as it reads after "from" or "asking". */
  from: string;
  bg: string;
  titleColor: string;
  issuerColor: string;
  /** Screen that opens when the card is tapped or carried out of the pocket. */
  href: '/passport' | '/license' | '/family' | '/veteran' | '/employee' | '/cac' | '/parks' | '/taxid';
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
    issuerColor: '#F3D4D7',
    href: '/family',
    face: { label: 'Parent', fields: [['Children', '2'], ['Records from', 'SSA'], ['Checked', 'Dec 2026']], labelColor: '#F3D4D7' },
  },
  veteran: {
    title: 'Veteran',
    issuer: 'Department of Veterans Affairs',
    from: 'VA',
    bg: C.cardGreen,
    titleColor: '#FFFFFF',
    issuerColor: '#D5E6DA',
    href: '/veteran',
    face: { label: 'Held by', fields: [['Verified by', 'VA'], ['Checked', 'Dec 2026'], ['Shown as', 'Yes or no']], labelColor: '#D5E6DA' },
  },
  employee: {
    title: 'Federal employee',
    issuer: 'Internal Revenue Service',
    from: 'the IRS',
    bg: C.cardTeal,
    titleColor: '#FFFFFF',
    issuerColor: '#CFE3E6',
    href: '/employee',
    face: { label: 'Held by', fields: [['Agency', 'IRS'], ['Verified by', 'Treasury'], ['Valid thru', '09 / 2029']], labelColor: '#CFE3E6' },
  },
  cac: {
    title: 'Common Access Card',
    issuer: 'Department of Defense',
    from: 'DoD',
    bg: C.cardKhaki,
    titleColor: '#FFFFFF',
    issuerColor: '#EADFC8',
    href: '/cac',
    face: { label: 'Held by', fields: [['Branch', 'Army'], ['Verified by', 'DoD'], ['Valid thru', '08 / 2028']], labelColor: '#EADFC8' },
  },
  // A card the wallet finds for you: the Park Service gives veterans and service members a free pass.
  // What kind it is depends on the person, so the store fills in the row of details.
  parks: {
    title: 'National parks pass',
    issuer: 'National Park Service',
    from: 'the Park Service',
    bg: C.cardRust,
    titleColor: '#FFFFFF',
    issuerColor: '#F2DCCB',
    href: '/parks',
    face: { label: 'Held by', fields: [['Kind', 'Military'], ['Admits', 'One car'], ['Valid thru', 'No end']], labelColor: '#F2DCCB' },
  },
  // The card someone with no Social Security number is given once the IRS has confirmed their taxpayer number.
  itin: {
    title: 'Taxpayer ID',
    issuer: 'Internal Revenue Service',
    from: 'the IRS',
    bg: C.cardSlate,
    titleColor: '#FFFFFF',
    issuerColor: '#CFDAE8',
    href: '/taxid',
    face: { label: 'Held by', fields: [['Kind', 'ITIN'], ['Issued by', 'IRS'], ['Checked', 'Dec 2026']], labelColor: '#CFDAE8' },
  },
};

/** Every card there is, in the order they are drawn. A person holds some of them. */
export const ALL_CARDS: CardId[] = ['passport', 'license', 'family', 'veteran', 'employee', 'cac', 'parks', 'itin'];

export type LogIcon = 'calc' | 'heart' | 'health' | 'bank' | 'building' | 'person' | 'plane' | 'qr' | 'id' | 'doc' | 'wallet';

/** A child on the Family card. Each has a Social Security card; some have a Trump Account to claim or manage. */
export type Child = { name: string; first: string; age: number; born: string; trump?: 'active' | 'claim' };

/** Something an agency or app is asking this person for. Each has its own screen. */
export type Ask = { id: 'claim' | 'ktn' | 'rental' | 'trip' | 'tax' | 'irs'; icon: LogIcon; title: string; sub: string; href: '/claim' | '/ktn' | '/rental' | '/trip' | '/tax' | '/irs' };

/** The free parks pass this person can be given, and the fact that earns it. */
export type Pass = { kind: string; short: string; thru: string; why: string; proof: string; from: string };

export type LogEntry = {
  id: string;
  icon: LogIcon;
  title: string;
  what: string;
  meta: string;
  status: 'Active' | 'Shared' | 'Declined' | 'Expired' | 'Ended';
  active: boolean;
};

export type PersonaId = 'jordan' | 'casey' | 'ana';

export type Persona = {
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
  /** Children already on the Family card, and the sample child that "Add a child" adds. */
  children: Child[];
  nextChild: Child;
  /** Open requests waiting for an answer. */
  asks: Ask[];
  /** The pass that "Check for cards" finds, for someone who has earned one. */
  pass?: Pass;
  /**
   * Someone with no Social Security number, who files taxes with an Individual Taxpayer Identification Number.
   * They start signed in and not verified. The wallet verifies them from the chip in their own country's passport
   * and the record the IRS made when it issued the number.
   */
  itin?: {
    /** The sample number, and the same number with all but the end hidden. */
    number: string;
    masked: string;
    /** The country that issued the passport, and when the passport on the chip runs out. */
    country: string;
    passportThru: string;
    /** The year the IRS issued the number, against a passport that has since been renewed. */
    since: string;
  };
  /**
   * The facts behind the Verified person card. An ID goes out of date: people move and change their names.
   * The wallet keeps what the ID says apart from what is true now, so nobody has to retype an old address to pass a check.
   */
  identity: {
    /** A name still printed on an ID after a legal name change. */
    oldName?: { name: string; where: string };
    idAddress: string;
    /** Where that address is printed. Left out, it is the driver’s license. */
    idSource?: string;
    /** The record the legal name matches. Left out, it is Social Security. */
    nameSource?: string;
    currentAddress: string;
    /** Sample addresses to move to. The prototype offers these instead of asking anyone to type one. */
    moves: string[];
  };
  delegation: {
    /** Where a delegate would act for this person. An example, not a claim about that agency. */
    agency: string;
    can: string[];
    people: { name: string; relation: string; sub: string; icon: 'spouse' | 'heart' | 'person' }[];
    /** People this person acts for, besides their own children. */
    actFor: { title: string; sub: string }[];
  };
  log: LogEntry[];
};

export const PERSONAS: Record<PersonaId, Persona> = {
  jordan: {
    id: 'jordan',
    name: 'Jordan Rivera',
    first: 'Jordan',
    initials: 'JR',
    about: 'Parent, veteran, IRS employee',
    born: '04/12/1988',
    cards: ['passport', 'license', 'family', 'veteran', 'employee'],
    children: [
      { name: 'Sam Rivera', first: 'Sam', age: 9, born: '08/30/2017', trump: 'active' },
      { name: 'Mia Rivera', first: 'Mia', age: 1, born: '05/14/2025', trump: 'claim' },
    ],
    nextChild: { name: 'Leo Rivera', first: 'Leo', age: 6, born: '03/09/2020' },
    asks: [
      { id: 'claim', icon: 'bank', title: 'Trump Accounts', sub: 'Asks who can manage Mia’s account.', href: '/claim' },
      { id: 'tax', icon: 'calc', title: 'Tax preparer app', sub: 'Asks for records to file your return.', href: '/tax' },
      { id: 'rental', icon: 'id', title: 'Car rental app', sub: 'Asks if you may drive.', href: '/rental' },
    ],
    pass: { kind: 'Military Lifetime Pass', short: 'Lifetime', thru: 'No end', why: 'Free for life for veterans', proof: 'Veteran status, yes or no', from: 'VA' },
    identity: { idAddress: '12 Sample St, Columbus', currentAddress: '34 Example Ave, Brooklyn', moves: ['90 Sample Blvd, Queens', '21 Example Ln, Jersey City'] },
    delegation: {
      agency: 'VA',
      can: ['Appointments and messages', 'Prescription refills', 'Claims and benefits', 'Health records'],
      people: [
        { name: 'Alex Rivera', relation: 'Spouse', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Morgan Lee', relation: 'Caregiver', sub: 'Caregiver · verified person', icon: 'heart' },
      ],
      actFor: [{ title: 'Elena Rivera', sub: 'Your mother · Medicare.gov' }],
    },
    log: [
      { id: 'medicare', icon: 'heart', title: 'Medicare.gov', what: 'Caregiver link to a parent', meta: 'SSA · renews Nov 18, 2027', status: 'Active', active: true },
      { id: 'health', icon: 'health', title: 'HealthCare.gov', what: 'Household income and size', meta: 'IRS · one-time, Dec 2', status: 'Shared', active: false },
      { id: 'lender', icon: 'bank', title: 'Mortgage lender', what: 'Three years of returns', meta: 'IRS · Nov 24', status: 'Declined', active: false },
      { id: 'state', icon: 'building', title: 'State tax agency', what: 'Verified person, address', meta: 'GSA · ended Oct 9', status: 'Expired', active: false },
    ],
  },
  casey: {
    id: 'casey',
    name: 'Casey Morgan',
    first: 'Casey',
    initials: 'CM',
    about: 'Army sergeant who flies with a CAC',
    born: '09/03/1996',
    cards: ['passport', 'license', 'cac'],
    children: [],
    nextChild: { name: 'Avery Morgan', first: 'Avery', age: 3, born: '07/21/2023' },
    asks: [
      { id: 'ktn', icon: 'plane', title: 'Airline app', sub: 'Asks for your traveler number.', href: '/ktn' },
      { id: 'trip', icon: 'doc', title: 'Airline check-in', sub: 'Asks for your passport details.', href: '/trip' },
    ],
    pass: { kind: 'Military Annual Pass', short: 'Annual', thru: '12 / 2027', why: 'Free each year for service members', proof: 'Active duty, yes or no', from: 'DoD' },
    identity: {
      oldName: { name: 'Casey Whitfield', where: 'On your license · changed in 2024' },
      idAddress: '56 Sample Rd, Killeen',
      currentAddress: '78 Example Ct, Fayetteville',
      moves: ['15 Sample Way, Tacoma', '40 Example Dr, El Paso'],
    },
    delegation: {
      agency: 'TRICARE',
      can: ['Appointments and referrals', 'Prescription refills', 'Claims', 'Enrollment changes'],
      people: [
        { name: 'Riley Morgan', relation: 'Spouse', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Pat Morgan', relation: 'Parent', sub: 'Parent · verified person', icon: 'person' },
      ],
      actFor: [],
    },
    log: [
      { id: 'dts', icon: 'plane', title: 'Defense Travel System', what: 'Known Traveler Number', meta: 'DoD · saved to your profile', status: 'Active', active: true },
      { id: 'dmv', icon: 'building', title: 'State DMV', what: 'Verified person, address', meta: 'GSA · one-time, Nov 3', status: 'Shared', active: false },
      { id: 'lease', icon: 'bank', title: 'Apartment application', what: 'Proof of service, income', meta: 'DoD · Oct 12', status: 'Declined', active: false },
    ],
  },
  ana: {
    id: 'ana',
    name: 'Ana Lima',
    first: 'Ana',
    initials: 'AL',
    about: 'Files taxes with an ITIN, no SSN',
    born: '02/17/1991',
    cards: [],
    children: [],
    nextChild: { name: 'Luca Lima', first: 'Luca', age: 2, born: '06/04/2024' },
    asks: [{ id: 'irs', icon: 'calc', title: 'IRS Online Account', sub: 'Asks for a verified person.', href: '/irs' }],
    itin: { number: '900-00-0000', masked: '•••-••-0000', country: 'Brazil', passportThru: '05 / 2034', since: '2019' },
    identity: {
      idAddress: '18 Sample St, Newark',
      idSource: 'On your IRS record',
      nameSource: 'your passport and the IRS',
      currentAddress: '62 Example Ave, Queens',
      moves: ['7 Sample Ct, Elizabeth', '33 Example Rd, Yonkers'],
    },
    delegation: {
      agency: 'the IRS',
      can: ['Talk to the IRS for you', 'See your tax transcripts', 'Answer letters and notices', 'Check on a refund'],
      people: [
        { name: 'Rafa Lima', relation: 'Spouse', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Dana Cruz', relation: 'Tax preparer', sub: 'Tax preparer · verified person', icon: 'person' },
      ],
      actFor: [],
    },
    log: [],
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

/**
 * What can be copied into a phone's wallet: the card on top and every tucked card but one. The Family card
 * stays put, because it holds cards that belong to the children.
 */
export type Copyable = Exclude<CardId, 'family'> | 'person';
export const isCopyable = (id: unknown): id is Copyable => id === 'person' || (typeof id === 'string' && id !== 'family' && id in CARDS);

/** "1 child", "3 children". */
export const childCount = (n: number) => (n === 1 ? '1 child' : `${n} children`);

/** How many cards a parent holds for their children. */
export const heldFor = (children: Child[]) => children.reduce((n, c) => n + 1 + (c.trump ? 1 : 0), 0);
