// The sample people and cards the prototype can show. Every name and record here is made up.
import { sample as wed } from './proof/marriage.json';
import { sample } from './proof/utah.json';
import type { Receipt, RecordRequestId } from './records/routes';
import type { RecordId } from './records/files';
import type { History } from './verifier/questions';

export type CardId = 'passport' | 'license' | 'family' | 'veteran' | 'employee' | 'cac' | 'parks' | 'medicaid' | 'itin' | 'income';

export function moved<T>(list: T[], from: number, to: number) {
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
  /** Screen that opens when the card is tapped or carried out of the pocket. */
  href: `/${Exclude<CardId, 'itin'>}` | '/taxid';
};

export const CARDS: Record<CardId, CardDef> = {
  passport: {
    title: 'U.S. Passport',
    issuer: 'Department of State',
    from: 'the State Department',
    href: '/passport',
  },
  license: {
    title: 'Driver’s license',
    issuer: 'State DMV',
    from: 'the State DMV',
    href: '/license',
  },
  family: {
    title: 'Family',
    issuer: '2 children',
    from: 'Social Security',
    href: '/family',
  },
  veteran: {
    title: 'Veteran',
    issuer: 'Department of Veterans Affairs',
    from: 'VA',
    href: '/veteran',
  },
  employee: {
    title: 'Federal employee',
    // The department issues the badge, and its seal is on it (Sahil, 2026-12-28). The IRS is the bureau the person works in.
    issuer: 'Department of the Treasury',
    from: 'Treasury',
    href: '/employee',
  },
  cac: {
    title: 'Common Access Card',
    issuer: 'Department of Defense',
    from: 'DoD',
    href: '/cac',
  },
  // A card the wallet finds for you: the Park Service gives veterans and service members a free pass.
  // What kind it is depends on the person, so the store fills in the row of details.
  parks: {
    title: 'National parks pass',
    issuer: 'National Park Service',
    from: 'the Park Service',
    href: '/parks',
  },
  income: {
    title: 'Income proof',
    issuer: 'IRS',
    from: 'the IRS',
    href: '/income',
  },
  medicaid: {
    title: 'Utah Medicaid',
    issuer: 'Department of Workforce Services',
    from: 'DWS',
    href: '/medicaid',
  },
  itin: {
    title: 'Taxpayer ID',
    issuer: 'Internal Revenue Service',
    from: 'the IRS',
    href: '/taxid',
  },
};

/** The cards that say who you are. Every other card is something an agency gives you. */
export const IDS: readonly CardId[] = ['passport', 'license', 'veteran', 'employee', 'cac', 'itin'];

/** Every card there is, in the order they are drawn. A person holds some of them. */
export const ALL_CARDS = Object.keys(CARDS) as CardId[];

export type LogIcon = 'calc' | 'heart' | 'health' | 'bank' | 'building' | 'person' | 'plane' | 'qr' | 'id' | 'doc' | 'wallet';

/** A child on the Family card. Each has a Social Security card; some have a Trump Account to claim or manage. */
export type Child = { name: string; first: string; age: number; born: string; trump?: 'active' | 'claim' };

/** Something an agency or app is asking this person for. Each has its own screen. */
export type AskId = 'claim' | 'ktn' | 'rental' | 'trip' | 'tax';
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
  status: 'Active' | 'Shared' | 'Shown' | 'Declined' | 'Expired' | 'Ended' | 'Verified' | 'Pulled' | 'Exported' | 'Refused' | 'Blocked' | 'In review' | 'Confirmed' | 'Stopped';
  receipt?: Receipt;
  check?: History;
  pull?: RecordId;
  copy?: Copyable;
  delegate?: Delegate;
  request?: AskId | RecordRequestId;
};

export type PersonaId = 'jordan' | 'casey' | 'ana' | 'rosa' | 'maya';

export type IncomeChange = 'job' | 'hours' | 'lost';

export type Review = {
  caseNumber: `•••• ${string}`;
  due: string;
  through: string;
  spouse: string;
  employer: string;
  pay: string;
  monthly: string;
  coverage: string;
  other: { employer: string; wages: string; ask: string };
  followUp: { due: string; covered: string };
  snap: { due: string; through: string };
};

export const INCOME_CHANGES: Record<IncomeChange, { title: string; said: string; ask: string }> = {
  job: { title: 'I started a new job', said: 'You started a new job', ask: 'Your first pay stub from the new job' },
  hours: { title: 'My hours changed', said: 'Your hours changed', ask: 'Your most recent pay stub' },
  lost: { title: 'I lost my job', said: 'You lost your job', ask: 'The date your job ended' },
};

export const displayDate = (iso: string) => [iso.slice(5, 7), iso.slice(8, 10), iso.slice(0, 4)].join('/');

/** A tax return the IRS has received in someone’s name and is holding until they say whether they sent it. */
export type FiledReturn = {
  through: string;
  /** The spouse named on a joint return, who has already said yes on their own phone. */
  jointly?: string;
  refund: `$${string}`;
  /** The bank the return names for its refund. The wallet holds no bank account, so it has nothing to check this against. */
  to: string;
  kind: string;
  mask: `•••• ${string}`;
};

export type Persona = {
  passport: { number: string; expires: string };
  /**
   * An ID already in this phone’s own wallet, which the app can tell before it asks anything: Utah’s state-endorsed
   * identity, a mobile driver’s license from a state’s DMV, or one the wallet made from a passport. Left out, the
   * phone has none and the passport itself is scanned.
   */
  walletId?: 'state' | 'license' | 'passport';
  arrival: { code: string; city: string; goods: string };
  license: { category: string; state: string; agency: string; issuer: string; number: string; expires: string };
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
  /** The refund the IRS shows in its own app. The IRS pays it. Nothing here claims it, and the wallet holds no bank account. */
  refund: { amount: `$${string}` };
  /** Two returns that could arrive in this person’s name, and the case a stopped one opens. */
  returns?: { mine: FiledReturn; stolen: FiledReturn; caseNumber: `•••• ${string}` };
  /** Children already on the Family card, and the sample child that "Add a child" adds. */
  children: Child[];
  nextChild: Child;
  /** Open requests waiting for an answer. */
  asks: Ask[];
  /** The pass that "Check for cards" finds, for someone who has earned one. */
  pass?: Pass;
  /** Someone with no Social Security number, verified from a passport chip and the record the IRS made when it issued the number. */
  itin?: { number: string; masked: string; country: string; passportThru: string; since: string };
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
    people: { name: string; sub: string; icon: 'spouse' | 'heart' | 'person' }[];
    /** People this person acts for, besides their own children. */
    actFor: { shareId: string; title: string; sub: string }[];
  };
  review?: Review;
  marriage?: Marriage;
  log: LogEntry[];
};

export type Marriage = {
  spouse: string;
  date: string;
  clerk: string;
  county: string;
  record: `•••• ${string}`;
  tow: { yard: string; vehicle: string; plate: string; lot: string };
};

export function cardholder(id: CardId, person: Persona) {
  return id === 'license' ? person.identity.oldName?.name ?? person.name : person.name;
}

export const PERSONAS: Record<PersonaId, Persona> = {
  jordan: {
    id: 'jordan',
    passport: { number: 'A06853247', expires: '14 MAR 2033' },
    walletId: 'state',
    arrival: { code: 'SLC', city: 'Salt Lake City', goods: 'One book for $18 · personal use' },
    name: `${sample.fields.given_name} ${sample.fields.family_name}`,
    license: { category: 'D', state: 'Utah', agency: 'Utah Driver License Division', issuer: 'Utah DLD', number: sample.fields.document_number, expires: displayDate(sample.fields.expiry_date) },
    first: 'Jordan',
    initials: 'JR',
    about: 'Parent, veteran, IRS employee',
    born: displayDate(sample.fields.birth_date),
    cards: ['family', 'employee', 'veteran', 'license', 'passport'],
    refund: { amount: '$1,284' },
    returns: {
      mine: { through: 'Tax preparer app', jointly: `${wed.fields.spouse_given_name} ${wed.fields.spouse_family_name}`, refund: '$1,406', to: 'Chase', kind: 'Checking', mask: '•••• 0148' },
      stolen: { through: 'Quillfen Tax Online', refund: '$9,870', to: 'Larkspur Row Bank', kind: 'Prepaid card', mask: '•••• 5531' },
      caseNumber: '•••• 2291',
    },
    children: [
      { name: 'Sam Rivera', first: 'Sam', age: 9, born: '08/30/2017', trump: 'active' },
      { name: 'Mia Rivera', first: 'Mia', age: 1, born: '05/14/2025', trump: 'claim' },
    ],
    nextChild: { name: 'Leo Rivera', first: 'Leo', age: 6, born: '03/09/2020' },
    asks: [
      { id: 'claim', icon: 'bank', title: 'Trump Accounts', sub: 'Asks who can manage Mia’s account.', meta: 'Treasury · one time, today' },
      { id: 'tax', icon: 'calc', title: 'Tax preparer app', sub: 'Asks for records to file your return.', meta: 'IRS · ends Apr 15, 2027' },
      { id: 'rental', icon: 'id', title: 'Car rental app', sub: 'Asks if you may drive.', meta: 'Utah DLD · this rental, today' },
    ],
    pass: { kind: 'Military Lifetime Pass', short: 'Lifetime', thru: 'No end', why: 'Free for life for veterans', proof: 'Veteran status, yes or no', from: 'VA' },
    identity: { idAddress: '419 Flintleaf Ln, Provo, UT 84604', currentAddress: '68 Elkstone Dr, Ogden, UT 84403', moves: ['31 Bluffpine Rd, Logan, UT 84321', '127 Sagehill Ct, Sandy, UT 84092'] },
    delegation: {
      agency: 'VA',
      can: ['Appointments and messages', 'Prescription refills', 'Claims and benefits', 'Health records'],
      people: [
        { name: 'Alex Rivera', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Morgan Lee', sub: 'Caregiver · verified person', icon: 'heart' },
      ],
      actFor: [{ shareId: 'medicare', title: 'Elena Rivera', sub: 'Your mother · Medicare.gov' }],
    },
    marriage: {
      spouse: `${wed.fields.spouse_given_name} ${wed.fields.spouse_family_name}`,
      date: 'June 14, 2014',
      clerk: 'Utah County Clerk',
      county: 'Provo, Utah County',
      record: '•••• 4182',
      tow: { yard: 'Cinderwash Tow Yard', vehicle: '2019 Subaru Outback', plate: 'F48 2RT', lot: 'Ogden lot · row C' },
    },
    review: {
      caseNumber: '•••• 8317',
      due: 'December 31, 2026',
      through: 'December 31, 2027',
      spouse: 'Alex',
      employer: 'Internal Revenue Service, Ogden',
      pay: '$1,574 every two weeks',
      monthly: 'About $3,410 a month',
      coverage: 'None on file for your children',
      other: { employer: 'Snowbasin Resort', wages: '$2,180 paid July to September', ask: 'Your last pay stub from Snowbasin Resort, or the date that job ended' },
      followUp: { due: 'January 15, 2027', covered: 'January 31, 2027' },
      snap: { due: 'January 31, 2027', through: 'July 31, 2027' },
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
    passport: { number: 'A09583412', expires: '10 SEP 2035' },
    arrival: { code: 'CLT', city: 'Charlotte', goods: 'One scarf for $32 · a gift' },
    name: 'Casey Morgan',
    license: { category: 'C', state: 'North Carolina', agency: 'North Carolina Division of Motor Vehicles', issuer: 'NCDMV', number: '000067351942', expires: '06/30/2030' },
    first: 'Casey',
    initials: 'CM',
    about: 'Army sergeant who flies with a CAC',
    born: '09/03/1996',
    cards: ['cac', 'license', 'passport'],
    refund: { amount: '$640' },
    children: [],
    nextChild: { name: 'Avery Morgan', first: 'Avery', age: 3, born: '07/21/2023' },
    asks: [
      { id: 'ktn', icon: 'plane', title: 'Airline app', sub: 'Asks for your traveler number.', meta: 'DoD · this booking, today' },
      { id: 'trip', icon: 'doc', title: 'Airline check-in', sub: 'Asks for your passport details.', meta: 'State · this flight, today' },
    ],
    pass: { kind: 'Military Annual Pass', short: 'Annual', thru: '12 / 2027', why: 'Free each year for service members', proof: 'Active duty, yes or no', from: 'DoD' },
    identity: {
      oldName: { name: 'Casey Whitfield', where: 'On your license · changed in 2024' },
      idAddress: '642 Foxmere Rd, Cary, NC 27513',
      currentAddress: '56 Pinewind Ct, Fayetteville, NC 28303',
      moves: ['121 Salalwood Pl, Tacoma, WA 98402', '793 Mesa Cove Dr, El Paso, TX 79902'],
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
  ana: {
    id: 'ana',
    passport: { number: 'FZ481207', expires: '14 MAY 2034' },
    arrival: { code: 'EWR', city: 'Newark', goods: 'Nothing to declare' },
    name: 'Ana Lima',
    license: { category: 'D', state: 'New York', agency: 'New York Department of Motor Vehicles', issuer: 'NYDMV', number: '000000000', expires: '02/17/2030' },
    first: 'Ana',
    initials: 'AL',
    about: 'Has an ITIN and no Social Security number',
    born: '02/17/1991',
    cards: ['itin'],
    refund: { amount: '$0' },
    children: [],
    nextChild: { name: 'Luca Lima', first: 'Luca', age: 2, born: '06/04/2024' },
    asks: [],
    itin: { number: '900-00-0000', masked: '•••-••-0000', country: 'Brazil', passportThru: '05 / 2034', since: '2019' },
    identity: {
      idAddress: '18 Kestrelwood St, Newark, NJ 07102',
      idSource: 'On your IRS record',
      nameSource: 'your passport and the IRS',
      currentAddress: '62 Marrowbrook Ave, Queens, NY 11375',
      moves: ['7 Dunlowe Ct, Elizabeth, NJ 07201', '33 Harrowgate Rd, Yonkers, NY 10701'],
    },
    delegation: {
      agency: 'the IRS',
      can: ['Talk to the IRS for you', 'See your tax transcripts', 'Answer letters and notices', 'Check on a refund'],
      people: [
        { name: 'Rafa Lima', sub: 'Spouse · on your tax return', icon: 'spouse' },
        { name: 'Dana Cruz', sub: 'Tax preparer · verified person', icon: 'person' },
      ],
      actFor: [],
    },
    log: [],
  },
  rosa: {
    id: 'rosa',
    passport: { number: 'A04417726', expires: '22 JUL 2031' },
    walletId: 'passport',
    arrival: { code: 'CMH', city: 'Columbus', goods: 'Nothing to declare' },
    name: 'Rosa Delgado',
    license: { category: 'D', state: 'Ohio', agency: 'Ohio Bureau of Motor Vehicles', issuer: 'Ohio BMV', number: 'TK480217', expires: '08/11/2029' },
    first: 'Rosa',
    initials: 'RD',
    about: 'Retired, on a fixed income, raising a grandson',
    born: '08/11/1959',
    cards: [],
    refund: { amount: '$212' },
    children: [],
    nextChild: { name: 'Mateo Delgado', first: 'Mateo', age: 8, born: '10/02/2018' },
    asks: [],
    identity: {
      idAddress: '214 Quillfeather Ave, Harlow, OH 43199',
      currentAddress: '214 Quillfeather Ave, Harlow, OH 43199',
      moves: ['9 Tannery Bend Rd, Harlow, OH 43199', '51 Oxbow Mill Ct, Dayton, OH 45402'],
    },
    delegation: {
      agency: 'Social Security',
      can: ['Talk to Social Security for you', 'See your benefit letters', 'Report a change', 'Update your address'],
      people: [
        { name: 'Ines Delgado', sub: 'Daughter · verified person', icon: 'heart' },
        { name: 'Paul Okafor', sub: 'Benefits counselor · verified person', icon: 'person' },
      ],
      actFor: [],
    },
    log: [
      { id: 'ssa-letter', icon: 'heart', title: 'my Social Security', what: 'Benefit letter', meta: 'SSA · one-time, Dec 1', status: 'Shared' },
    ],
  },
  // A Californian with the DMV’s mobile driver’s license in the phone’s wallet. A California license is good for five
  // years and runs out on a birthday. The number is invented.
  maya: {
    id: 'maya',
    passport: { number: 'A02295518', expires: '19 NOV 2032' },
    walletId: 'license',
    arrival: { code: 'FAT', city: 'Fresno', goods: 'Nothing to declare' },
    name: 'Maya Tran',
    license: { category: 'C', state: 'California', agency: 'California Department of Motor Vehicles', issuer: 'California DMV', number: 'Y0000000', expires: '03/22/2030' },
    first: 'Maya',
    initials: 'MT',
    about: 'Has a California mobile driver’s license',
    born: '03/22/1994',
    cards: ['license'],
    refund: { amount: '$318' },
    children: [],
    nextChild: { name: 'Theo Tran', first: 'Theo', age: 4, born: '06/11/2022' },
    asks: [],
    identity: {
      idAddress: '41 Larkmere Way, Fresno, CA 93721',
      currentAddress: '41 Larkmere Way, Fresno, CA 93721',
      moves: ['27 Saltbrush Ct, Sacramento, CA 95814', '605 Fogline St, Oakland, CA 94607'],
    },
    delegation: {
      agency: 'the IRS',
      can: ['Talk to the IRS for you', 'See your tax transcripts', 'Answer letters and notices', 'Check on a refund'],
      people: [
        { name: 'Linh Tran', sub: 'Parent · verified person', icon: 'person' },
        { name: 'Omar Haddad', sub: 'Tax preparer · verified person', icon: 'person' },
      ],
      actFor: [],
    },
    log: [],
  },
};

/** "Sam, Mia and Leo": first names read as a list. */
export function listNames(names: string[]) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The wallets that come with a phone. A card here can be copied into one of them. */
export const PHONE_WALLETS = ['Apple Wallet', 'Google Wallet', 'Samsung Wallet'] as const;
export type PhoneWallet = (typeof PHONE_WALLETS)[number];

export type Copyable = Exclude<CardId, 'family' | 'medicaid' | 'income'> | 'person';
export const isCopyable = (id: unknown): id is Copyable => id === 'person' || (typeof id === 'string' && id !== 'family' && id !== 'medicaid' && id !== 'income' && Object.hasOwn(CARDS, id));

/**
 * A card in the wallet's pile: one of the person's own, or a child's Trump Account, one card for each child who has
 * one (Sahil, 2026-12-28). The Family card is not in the pile. Its place in the order is where those accounts go.
 */
export type Held = CardId | `account:${number}`;
export const accountOf = (held: Held) => (held.startsWith('account:') ? Number(held.slice(8)) : null);
/** The pile, back to front, from the order the wallet keeps. */
export const pileOf = (order: CardId[], children: Child[]) =>
  order.flatMap((id): Held[] => (id === 'family' ? children.flatMap((child, i): Held[] => (child.trump ? [`account:${i}`] : [])) : [id]));
/** The order to keep after the pile has been rearranged. The accounts move together, as the one place they have. */
export function orderOf(pile: Held[]): CardId[] {
  const first = pile.findIndex((held) => accountOf(held) !== null);
  return pile.flatMap((held, i): CardId[] => (accountOf(held) === null ? [held as CardId] : i === first ? ['family'] : []));
}

/** "1 child", "3 children". */
export const childCount = (n: number) => (n === 1 ? '1 child' : `${n} children`);

/** How many cards a parent holds for their children. */
export const heldFor = (children: Child[], claimed: boolean) => children.reduce((n, child) => n + 1 + Number(child.trump === 'active' || (child.trump === 'claim' && claimed)), 0);
