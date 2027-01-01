// The rest of the forms on the list in coverage.ts that should fit: renewals and reports for Medicaid and SNAP, Social
// Security's questions about a person's day, and estimated tax (Sahil, 2027-01-01: “Keep going expansively supporting
// 99.99% of forms by use”). Read on January 1, 2027. docs/hosted-forms/coverage.md says from what.

const OFTEN = `
type Often = 'Hourly' | 'Weekly' | 'Every 2 weeks' | 'Twice a month' | 'Monthly' | 'Yearly';
`;

/** The federal model renewal form. A state fills in what it already knows before it sends one. */
export const CMS_RENEWAL = `/**
 * Renew your Medicaid
 * @form Medicaid renewal (federal model form)
 * @sign I’m signing this form under penalty of perjury, which means I’ve given true answers to all of the questions to the best of my knowledge. I know that I may be subject to penalties under federal law if I give false information.
 * @rule count(people) > 0 || renewing: Say who is renewing.
 * @without a new person’s immigration documents (Attachments A and D), American Indian and Alaska Native income (Attachment B) and naming a representative (Attachment C)
 */
type MedicaidRenewal = {
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    address: MailingAddress;
    socialSecurityNumber: SocialSecurityNumber;
    phone: Phone;
    email?: Email;
  };
  /** Are you renewing your own Medicaid? */
  renewing: boolean;
  /** Your taxes */
  taxes: {
    /** Will you file a federal tax return? */
    filing: false | {
      /** With a spouse? */
      joint: false | { spouse: SpouseName };
    };
    /** Will someone else claim you on their return? */
    claimed: false | {
      /** Who? */
      by: PersonName;
    };
  };
  /** Anyone else in your household?
   *  @each Person */
  people: Person[];
  /** Has anyone moved out or left your tax return? */
  left: {
    /** Who? */
    name: PersonName;
  }[];
  /** Does anyone renewing have other health insurance? */
  insurance: false | {
    /** What kind? */
    kind: 'Medicare' | 'TRICARE' | 'Veterans’ coverage' | 'An employer' | 'Other';
    /** Which company?
     *  @sample Sample Health */
    company: string;
    /** What’s the policy number?
     *  @sample SAMPLE-0001 */
    policy: string;
    /** Is it a state employee plan? */
    state: boolean;
    /** Who does it cover?
     *  @sample Jordan Rivera */
    covers: string;
  };
  /** Does any of this fit someone renewing? */
  more: {
    /** Is anyone pregnant? */
    pregnant: false | {
      /** Who? */
      who: PersonName;
      /** How many babies?
       *  @min 1
       *  @sample 1 */
      babies: number;
      /** When is the due date?
       *  @sample 06/01/2027 */
      due: Date;
    };
    /** Is anyone an American Indian or Alaska Native? */
    native: boolean;
    /** Does anyone need long-term care, or regular care at home? */
    care: false | { /** Who? */ who: PersonName };
    /** Is anyone blind or terminally ill? */
    blind: false | { /** Who? */ who: PersonName };
    /** Is anyone 18 to 22 and a full-time student? */
    student: false | { /** Who? */ who: PersonName };
    /** Was anyone in foster care at 18 or older? */
    foster: false | { /** Who? */ who: PersonName };
    /** Is anyone in jail or prison? */
    jailed: false | { /** Who? */ who: PersonName };
  };
  /** Another job in the household? */
  jobs: {
    /** Who works there? */
    who: PersonName;
    /** Where?
     *  @sample Sample Resort */
    employer: string;
    /** What does it pay, before taxes?
     *  @sample 1400 */
    wages: Dollars;
    /** How often? */
    every: Often;
    /** How many hours a week?
     *  @when every === 'Hourly'
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
  }[];
  /** Is anyone self-employed? */
  own: false | {
    /** Who? */
    who: PersonName;
    /** What kind of work?
     *  @sample Dog walking */
    work: string;
    /** What’s left each month, after expenses? */
    net: Dollars;
  };
  /** Any other income? */
  other: {
    /** Who gets it? */
    who: PersonName;
    kind: 'Unemployment' | 'Social Security' | 'Pension' | 'Retirement accounts' | 'Alimony' | 'Farming or fishing' | 'Rent or royalties' | 'Other';
    /** How much? */
    amount: Dollars;
    /** How often? */
    every: Often;
  }[];
  /** Does the income change from month to month? */
  changes: false | {
    /** What do you expect for the year?
     *  @sample 21000 */
    year: Dollars;
  };
  /** Any deductions? */
  deductions: {
    kind: 'Alimony paid' | 'Student loan interest' | 'Other';
    /** How much? */
    amount: Dollars;
    /** How often? */
    every: Often;
  }[];
  /** For how long can the agency use your tax returns to renew this?
   *  @help You can change your mind later. */
  renewFor: '5 years' | '4 years' | '3 years' | '2 years' | '1 year' | 'Don’t use them';
};

type Person = {
  name: ChildName;
  born: ChildBirthDate;
  /** What are they to you? */
  relationship: 'Child' | 'Spouse' | 'Parent' | 'Other relative' | 'Not related';
  /** What’s their sex? */
  sex: 'Female' | 'Male';
  /** Are they new to the household or your tax return? */
  isNew: boolean;
  /** Do they want Medicaid? */
  wants: false | {
    /** What’s their Social Security number? */
    number: PersonSSN;
    /** Are they a U.S. citizen or national? */
    citizen: boolean;
  };
};
${OFTEN}`;

/** Rhode Island's SNAP-2, March 2020, for SNAP that is about to end. Every state has its own. */
export const RI_RECERTIFICATION = `/**
 * Keep getting SNAP
 * @form Rhode Island SNAP-2
 * @sign I certify under penalty of perjury that I have read the notice of rights, responsibilities and penalties, or had it read to me, and that my answers are correct and complete.
 * @without the dates of each day worked in the past five weeks, and a guardian’s signature
 */
type SnapRecertification = {
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    /** What’s your case number?
     *  @sample SAMPLE-0001 */
    caseNumber: string;
    phone: Phone;
    /** Which language do you speak most?
     *  @sample English */
    language: string;
    /** Do you need an interpreter? */
    interpreter: boolean;
    /** Can you read and write English? */
    english: boolean;
    /** Does any adult at home speak it?
     *  @when !english */
    someone: boolean;
  };
  /** Who else lives with you?
   *  @each Person */
  people: {
    name: ChildName;
    born: ChildBirthDate;
    /** What are they to you? */
    relationship: 'Child' | 'Spouse' | 'Parent' | 'Other relative' | 'Not related';
    /** Do they want SNAP? */
    wants: boolean;
    /** Do you buy and prepare food together? */
    sharesFood: boolean;
    /** Did they move in since your last form? */
    isNew: false | {
      /** What’s their Social Security number? */
      number: PersonSSN;
      /** Are they a U.S. citizen? */
      citizen: boolean;
    };
  }[];
  /** Has anyone moved out? */
  left: {
    /** Who? */
    name: PersonName;
    /** When?
     *  @sample 11/15/2026 */
    on: Date;
  }[];
  /** More about the household */
  home: {
    /** Does anyone live in a shelter, a group home or another facility? */
    facility: false | { /** Who, and where? */ where: string };
    /** Is anyone 16 or older in school or job training? */
    school: false | {
      /** Who? */
      who: PersonName;
      /** How much? */
      time: 'Full time' | 'Half time' | 'Less than half time';
      /** When do they finish?
       *  @sample 06/2027 */
      until: Month;
    };
    /** Is anyone ill, disabled or blind? */
    ill: false | { /** Who? */ who: PersonName; /** What’s the condition? */ what: string };
    /** Is anyone out of work or working part time? */
    unemployed: false | {
      /** Who? */
      who: PersonName;
      /** Did they turn down a job or training in the last 30 days? */
      refused: boolean;
    };
  };
  /** Another job in the household? */
  jobs: {
    /** Who works there? */
    who: PersonName;
    /** Where?
     *  @sample Sample Resort */
    employer: string;
    /** What were the last four paychecks, in all, before taxes?
     *  @sample 2800 */
    gross: Dollars;
    /** How many hours was that?
     *  @sample 120 */
    hours: number;
    /** Attach the pay stubs */
    stubs: Document;
  }[];
  /** Any other income? */
  other: {
    /** Who gets it? */
    who: PersonName;
    kind: 'Self-employment' | 'Child care for others' | 'Rent' | 'Child support' | 'SSI or Social Security' | 'Workers’ compensation' | 'Unemployment' | 'Pension' | 'Alimony' | 'Veterans’ benefits' | 'Other';
    /** How much? */
    amount: Dollars;
    /** How often? */
    every: Often;
  }[];
  /** Is anyone waiting to hear about a benefit? */
  waiting: false | { /** Who? */ who: PersonName; /** Which one? */ which: string };
  /** What do you pay for?
   *  @each Cost */
  costs: {
    kind: 'Rent or mortgage' | 'Property tax or home insurance' | 'Heating or cooling' | 'Electricity' | 'Phone' | 'Water, sewer or trash' | 'Child or adult care' | 'Court-ordered child support' | 'Medical costs for someone 60 or older, or disabled';
    /** How much? */
    amount: Dollars;
    /** How often? */
    every: Often;
  }[];
  /** Did you get a heating assistance grant at this address in the last 12 months? */
  heating: boolean;
  /** Did someone help you with this form? */
  helper: false | { name: PersonName; phone: Phone };
};
${OFTEN}`;

/** California's SAR 7, December 2014, sent halfway through the year. */
export const CA_PERIODIC = `/**
 * Send your six-month report
 * @form California SAR 7
 * @sign I declare under penalty of perjury that the facts in this report are true, correct and complete.
 * @due The 5th of the month after the report month. Sign it after the report month ends.
 * @without the two questions only for CalWORKs, the second signature for cash aid, and a witness to a mark
 */
type PeriodicReport = {
  name: FullName;
  address: MailingAddress;
  phone: Phone;
  /** Which month is this for?
   *  @sample 12/2026 */
  month: Month;
  /** Who else lives with you?
   *  @each Person */
  people: {
    name: ChildName;
    born: ChildBirthDate;
    /** What are they to you? */
    relationship: 'Child' | 'Spouse' | 'Parent' | 'Other relative' | 'Not related';
    /** Do you buy and prepare food together? */
    sharesFood: boolean;
  }[];
  /** Since your last report */
  since: {
    /** Did anyone move in or out? */
    moved: false | {
      /** Who? */
      who: PersonName;
      /** Which way? */
      way: 'In' | 'Out';
      /** When?
       *  @sample 11/15/2026 */
      on: Date;
    };
    /** Did you move? */
    address: false | {
      /** When?
       *  @sample 11/15/2026 */
      on: Date;
      /** What do you pay for rent or a mortgage each month?
       *  @sample 1100 */
      rent: Dollars;
      /** And property tax and home insurance, if you pay them yourself?
       *  @sample 0 */
      taxes: Dollars;
      /** Which utilities do you pay for? */
      utilities?: ('Phone' | 'Trash' | 'Water' | 'Electricity or gas' | 'Other heating or cooling')[];
    };
    /** Did medical costs go up for someone 60 or older, or disabled? */
    medical: false | { /** Who? */ who: PersonName; /** To how much? */ amount: Dollars; /** Attach proof */ proof: Document };
    /** Did the child support someone pays change? */
    support: false | { /** Who pays it? */ who: PersonName; /** How much this month? */ amount: Dollars; /** Attach proof */ proof: Document };
    /** Did the cost of care go up for someone who works, looks for work or goes to school? */
    care: false | { /** Who pays it? */ who: PersonName; /** How much? */ amount: Dollars; /** Care for whom? */ whom: string };
    /** Did anyone get, buy, sell, trade or give away property or money? */
    property: false | {
      /** Who? */
      who: PersonName;
      /** What happened? */
      what: 'Bought' | 'Sold' | 'Gave away' | 'Spent' | 'Got as a gift' | 'Traded' | 'Won' | 'Other';
      /** What was it?
       *  @sample A used car */
      thing: string;
      /** When?
       *  @sample 11/15/2026 */
      on: Date;
      /** What’s it worth? */
      value: Dollars;
    };
  };
  /** Another job this month?
   *  @max 3 */
  jobs: {
    /** Who works there? */
    who: PersonName;
    /** Where?
     *  @sample Sample Resort */
    employer: string;
    /** Is it self-employment? */
    own: boolean;
    /** What did it pay this month, before taxes?
     *  @sample 1400 */
    gross: Dollars;
    /** How often? */
    every: 'Weekly' | 'Every 2 weeks' | 'Twice a month' | 'Monthly' | 'Other';
    /** How many hours this month?
     *  @min 0
     *  @sample 120 */
    hours: number;
    /** Attach proof */
    proof: Document;
  }[];
  /** Will pay from work change in the next six months? */
  jobsChange: false | { /** How? */ how: LongText };
  /** Any other money this month?
   *  @help Social Security, unemployment, veterans’ benefits, support, loans and gifts all count. */
  other: {
    /** From where?
     *  @sample Child support */
    from: string;
    /** How much? */
    amount: Dollars;
    /** When?
     *  @sample 12/10/2026 */
    on: Date;
  }[];
  /** Will other money change in the next six months? */
  otherChange: false | { /** How? */ how: LongText };
  /** Do you want to stop anything? */
  stop?: ('CalWORKs' | 'CalFresh' | 'Medi-Cal')[];
};
`;

/** Utah's form 475, March 2025. It has a place for a signature and no words to sign. */
export const UTAH_CHANGE = `/**
 * Report a change
 * @form DWS-ESD 475
 * @due For SNAP, the 10th of the month after the change. For medical, child care and financial help, within 10 days of it.
 * @rule !(has(help.yours) && has(help.theirs)) || help.yours + help.theirs > 0: Say what each of you pays.
 */
type ChangeReport = {
  name: FullName;
  socialSecurityNumber: SocialSecurityNumber;
  /** What’s your case number?
   *  @sample SAMPLE-0001 */
  caseNumber: string;
  /** What changed?
   *  @sample I started a job at Sample Resort on December 7. */
  change: LongText;
  /** Will it last past this month? */
  lasting: boolean;
  /** Did you move? */
  moved: false | {
    /** What’s the new address? */
    to: Address;
    /** What do you pay for rent or a mortgage each month?
     *  @sample 1100 */
    rent: Dollars;
    /** Which utilities do you pay for? */
    utilities?: ('Heating' | 'Cooling' | 'Phone' | 'Electric' | 'Water, sewer or garbage')[];
  };
  /** Does someone help you pay these?
   *  @when moved */
  help: false | {
    /** Who? */
    who: PersonName;
    /** What do you pay?
     *  @sample 700 */
    yours: Dollars;
    /** What do they pay?
     *  @sample 400 */
    theirs: Dollars;
  };
  /** Do you want to stop any help? */
  stop: false | {
    /** Which? */
    which: ('Financial' | 'Medicaid' | 'SNAP' | 'Child care')[];
    /** Why?
     *  @sample I earn enough now. */
    why: string;
  };
};
`;

/** One question set, asked of the person (SSA-3373) or of someone who knows them (SSA-3380), who may not know. */
function functionReport(other: boolean) {
  const they = (you: string, them: string) => (other ? them : you);
  const branch = (inside: string) => (other ? `{ answer: 'No' | 'Don’t know' } | { answer: 'Yes'; ${inside} }` : `false | { ${inside} }`);
  const yes = other ? `'Yes' | 'No' | 'Don’t know'` : 'boolean';
  const unsure = other ? ` | 'Don’t know'` : '';
  const how = '/** Tell us more */ more: LongText;';
  return `/**
 * ${they('Describe your day, for a disability claim', 'Describe someone’s day, for their disability claim')}
 * @form SSA-${they('3373', '3380')}-BK
 * @omb ${they('0960-0681', '0960-0635')}
 * @notice Social Security warns that a false statement made to get benefits can be a federal crime. The form has no signature.
 */
type FunctionReport = {
  ${other ? `/** Who is this about? */
  person: {
    /** What’s their name? */
    name: PersonName;
    /** What are they to you?
     *  @sample My brother */
    relationship: string;
    /** How long have you known them?
     *  @sample 20 years */
    known: string;
    /** How much time do you spend together, and what do you do? */
    together: LongText;
  };
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    phone: Phone;
    email?: Email;
  };` : `/** About you */
  you: {
    name: FullName;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
    phone: Phone;
    email?: Email;
  };`}
  /** Home */
  home: {
    /** ${they('Where do you live?', 'Where do they live?')} */
    place: 'House' | 'Apartment' | 'Boarding house' | 'Nursing home' | 'Shelter' | 'Group home' | 'Other'${unsure};
    /** Who with? */
    company: 'Alone' | 'With family' | 'With friends' | 'Other'${unsure};
  };
  /** ${they('How do your conditions limit your work?', 'How do their conditions limit their work?')} */
  limits: LongText;
  /** Each day */
  day: {
    /** What’s a day like, from waking up to going to bed? */
    typical: LongText;
    /** ${they('Do you take care of anyone else?', 'Do they take care of anyone else?')} */
    people: ${branch(how)};
    /** ${they('Do you take care of pets or other animals?', 'Do they take care of pets or other animals?')} */
    animals: ${branch(how)};
    /** Does anyone help with that? */
    helped: ${branch(how)};
    /** ${they('What could you do before that you can’t do now?', 'What could they do before that they can’t do now?')} */
    before: LongText;
    /** Do the conditions affect sleep? */
    sleep: ${branch(how)};
  };
  /** Personal care */
  care: {
    /** Is any of this a problem? */
    hard?: ('Dressing' | 'Bathing' | 'Hair care' | 'Shaving' | 'Eating' | 'Using the toilet' | 'Other')[];
    /** How so?
     *  @when has(hard) */
    how: LongText;
    /** ${they('Do you need reminders to take care of yourself?', 'Do they need reminders to take care of themselves?')} */
    reminders: ${branch(how)};
    /** And help or reminders with medicine? */
    medicine: ${branch(how)};
  };
  /** Meals */
  meals: {
    /** ${they('Do you make your own meals?', 'Do they make their own meals?')} */
    cooks: ${yes};
    /** What kind, how often and how long does it take?
     *  @when ${they('cooks', "cooks === 'Yes'")} */
    which: LongText;
    /** Why not?
     *  @when ${they('!cooks', "cooks === 'No'")} */
    why: LongText;
  };
  /** House and yard work */
  chores: {
    /** ${they('Which chores can you do, how often and for how long?', 'Which chores do they do, how often and for how long?')} */
    which: LongText;
    /** ${they('Do you need help or encouragement?', 'Do they need help or encouragement?')} */
    help: ${branch(how)};
  };
  /** Getting around */
  around: {
    /** ${they('How often do you go outside?', 'How often do they go outside?')}
     *  @sample Twice a week */
    outside: string;
    /** How? */
    travel?: ('Walk' | 'Drive' | 'Ride in a car' | 'Bicycle' | 'Public transportation' | 'Other')[];
    /** ${they('Can you go out alone?', 'Can they go out alone?')} */
    alone: ${yes};
    /** ${they('Do you drive?', 'Do they drive?')} */
    drives: ${yes};
    /** Why not?
     *  @when ${they('!alone || !drives', "alone === 'No' || drives === 'No'")} */
    why: LongText;
  };
  /** Shopping */
  shopping: {
    /** ${they('How do you shop?', 'How do they shop?')} */
    ways?: ('In stores' | 'By phone' | 'By mail' | 'By computer')[];
    /** What for, how often and for how long?
     *  @when has(ways) */
    what: LongText;
  };
  /** Money */
  money: {
    /** ${they('Which of these can you do?', 'Which of these can they do?')} */
    can?: ('Pay bills' | 'Count change' | 'Handle a savings account' | 'Use a checkbook or money orders')[];
    /** Has that changed since the conditions began? */
    changed: ${branch(how)};
  };
  /** Free time */
  free: {
    /** ${they('What are your hobbies, and how often do you do them?', 'What are their hobbies, and how often do they do them?')} */
    hobbies: LongText;
    /** What has changed? */
    changes: LongText;
    /** ${they('How do you spend time with others?', 'How do they spend time with others?')} */
    others?: ('In person' | 'Phone' | 'Email' | 'Texting' | 'Mail' | 'Video chat' | 'Other')[];
    /** ${they('Where do you go regularly?', 'Where do they go regularly?')}
     *  @sample The library */
    places: string;
    /** ${they('Do you need someone to go with you?', 'Do they need someone to go with them?')} */
    accompanied: ${yes};
    /** Any problems getting along with others? */
    problems: ${branch(how)};
  };
  /** Abilities */
  abilities: {
    /** What do the conditions affect? */
    affected: ('Lifting' | 'Squatting' | 'Bending' | 'Standing' | 'Reaching' | 'Walking' | 'Sitting' | 'Kneeling' | 'Talking' | 'Hearing' | 'Stair climbing' | 'Seeing' | 'Memory' | 'Completing tasks' | 'Concentration' | 'Understanding' | 'Following instructions' | 'Using hands' | 'Getting along with others'${unsure})[];
    /** How so? */
    how: LongText;
    /** Which hand? */
    hand: 'Right' | 'Left'${unsure};
    /** ${they('How far can you walk before you rest, and for how long?', 'How far can they walk before they rest, and for how long?')}
     *  @sample Two blocks, then ten minutes */
    walk: string;
    /** ${they('How long can you pay attention?', 'How long can they pay attention?')}
     *  @sample Half an hour */
    attention: string;
    /** ${they('Do you finish what you start?', 'Do they finish what they start?')} */
    finishes: ${yes};
    /** How well do written instructions go?
     *  @sample Well, if I can read them twice */
    written: string;
    /** And spoken ones?
     *  @sample Not well if there are many steps */
    spoken: string;
    /** How well with bosses, police or other authority?
     *  @sample Fine */
    authority: string;
    /** ${they('Have you lost a job over getting along with others?', 'Have they lost a job over getting along with others?')} */
    fired: ${branch(how)};
    /** How well with stress?
     *  @sample Not well */
    stress: string;
    /** And changes in routine?
     *  @sample It takes a few days */
    routine: string;
    /** Any unusual behavior or fears? */
    fears: false | { ${how} };
  };
  /** ${they('Do you use any of these?', 'Do they use any of these?')} */
  aids?: ('Crutches' | 'Cane' | 'Hearing aid' | 'Walker' | 'Brace or splint' | 'Glasses or contact lenses' | 'Wheelchair' | 'Artificial limb' | 'Artificial voice box' | 'Other')[];
  /** Who prescribed them, when, and when are they needed?
   *  @when has(aids) */
  aidsWhen: LongText;
  /** Does any medicine have side effects?
   *  @help Only for medicine taken now. */
  medicines: {
    /** Which medicine?
     *  @sample Sample medicine */
    name: string;
    /** What does it do?
     *  @sample Makes me sleepy */
    effect: string;
  }[];
  /** Anything else? */
  remarks?: LongText;
};
`.replace(other ? /@sample Well, if I can/ : /$^/, '@sample Well, if they can').replace(other ? /@sample Makes me/ : /$^/, '@sample Makes them');
}
/** SSA-3373-BK, August to October 2026. */
export const SSA_FUNCTION = functionReport(false);
/** SSA-3380-BK, August 2026. */
export const SSA_FUNCTION_OTHER = functionReport(true);

/** SSA-1372-BK, August 2024. The student signs it in ink, and the school fills in a page of its own. */
export const SSA_STUDENT = `/**
 * Tell Social Security you’re in school
 * @form SSA-1372-BK
 * @omb 0960-0105
 * @finish ink
 * @sign I declare under penalty of perjury that the information here is true and correct. I know that Social Security will use the earnings my employers report, and I let my school tell Social Security whether I am a student.
 * @without the page the school’s official fills in and signs
 */
type StudentStatement = {
  name: FullName;
  address: MailingAddress;
  socialSecurityNumber: SocialSecurityNumber;
  phone: Phone;
  /** Are you in school full time now? */
  attending: false | {
    /** What’s the school called?
     *  @sample Sample High School */
    school: string;
    /** What’s its address? */
    address: Address;
    /** When did the school year begin?
     *  @sample 08/2026 */
    began: Month;
    /** When will it end?
     *  @sample 06/2027 */
    ends: Month;
    program: Program;
    /** How many hours a week?
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
    /** When do you expect to graduate?
     *  @sample 06/2027 */
    graduate: Month;
    /** Which months before then won’t you be full time?
     *  @sample None */
    away: string;
  };
  /** Last school year */
  last: {
    /** Were you at the same school? */
    same: boolean;
    /** Which school, and where?
     *  @when !same
     *  @sample Sample Middle School, Ogden, UT */
    school: string;
    program: Program;
    /** How many hours a week?
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
  };
  /** Are you disabled? */
  disabled: boolean;
  /** Are you married? */
  married: false | { /** Since when? */ since: Date };
  /** Will you earn more than the limit this year?
   *  @help Social Security prints this year’s limit on the form it sends you. */
  earning: false | {
    /** How much in all?
     *  @sample 26000 */
    total: Dollars;
    /** Which month will you first go over?
     *  @sample 10/2027 */
    first: Month;
  };
  /** Does an employer pay you to go to school? */
  paid: boolean;
  /** Do you have a bank account? */
  bank: boolean;
  /** Is there a warrant for your arrest for fleeing prosecution, confinement or custody? */
  warrant: boolean;
};

type Program = 'High school' | 'Home school' | 'GED' | 'Technical or vocational' | 'Other';
`;

/** SSA-11-BK. The form itself could not be read, so this follows Social Security's own manual for the people who take it. */
export const SSA_PAYEE = `/**
 * Ask to manage someone’s benefits
 * @form SSA-11-BK
 * @finish in-person
 * @notice Social Security decides who can be a payee. It asks these questions in an interview, in person where it can.
 * @without an organization’s own questions, someone asking to be paid directly again, and the exact words to sign, because only the manual for this form could be read
 */
type PayeeRequest = {
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    address: MailingAddress;
    socialSecurityNumber: SocialSecurityNumber;
    phone: Phone;
    /** How long have you lived there?
     *  @sample 6 years */
    there: string;
  };
  /** Who gets the benefits? */
  person: {
    name: PersonName;
    number: PersonSSN;
    /** What are they to you?
     *  @sample My mother */
    relationship: string;
    /** How long have you known them?
     *  @sample All my life */
    known: string;
    /** Why can’t they manage the money themselves? */
    why: LongText;
  };
  /** Looking after them */
  care: {
    /** Why should it be you? */
    you: LongText;
    /** How will you know what they need? */
    contact: LongText;
    /** Do they have a legal guardian or conservator? */
    guardian: false | { /** Who? */ name: PersonName; phone: Phone };
    /** Who do they live with?
     *  @sample With me */
    lives: string;
    /** Are they a child whose parent lives somewhere else? */
    parent: false | { /** Which parent, and where? */ who: string };
    /** Is there someone else who could do this? */
    others: false | { /** Who? */ name: PersonName; phone: Phone };
  };
  /** About your own money and record */
  record: {
    /** Do they owe you money, or will they? */
    creditor: false | { /** How much, and for what? */ what: string };
    /** Where does your income come from?
     *  @sample My job at Sample Resort */
    income: string;
    /** Can Social Security check your criminal record? */
    check: boolean;
    /** Were you ever convicted of a felony? */
    convicted: false | { /** What, and when? */ what: LongText };
    /** Is there a felony warrant for your arrest? */
    warrant: boolean;
  };
};
`;

/** Form 1040-ES for 2026: its worksheet, and the slip that goes with a payment. */
export const IRS_ESTIMATED = `/**
 * Work out your estimated tax
 * @form IRS Form 1040-ES
 * @omb 1545-0074
 * @due April 15, June 15 and September 15, 2026, and January 15, 2027
 * @notice This form has no signature. Most people don’t send the worksheet to the IRS, only the payment.
 * @table single 0 0.10, 12400 0.12, 50400 0.22, 105700 0.24, 201775 0.32, 256225 0.35, 640600 0.37
 * @table joint 0 0.10, 24800 0.12, 100800 0.22, 211400 0.24, 403550 0.32, 512450 0.35, 768700 0.37
 * @table head 0 0.10, 17700 0.12, 67450 0.22, 105700 0.24, 201750 0.32, 256200 0.35, 640600 0.37
 * @table separate 0 0.10, 12400 0.12, 50400 0.22, 105700 0.24, 201775 0.32, 256225 0.35, 384350 0.37
 * @without capital gains and qualified dividends, the alternative minimum tax, farming and fishing, the extra deduction for age or blindness, someone who can be claimed as a dependent, and both spouses being self-employed
 */
type EstimatedTax = {
  name: FullName;
  address: MailingAddress;
  socialSecurityNumber: SocialSecurityNumber;
  /** How will you file for 2026? */
  filing: 'Single' | 'Married filing jointly' | 'Head of household' | 'Married filing separately';
  /** About your spouse
   *  @when filing === 'Married filing jointly' */
  joint: { spouse: SpouseName; spouseSSN: PersonSSN };
  /** What do you expect in 2026? */
  expect: {
    /** Income, leaving out self-employment
     *  @sample 30000 */
    income: Dollars;
    /** Profit from self-employment
     *  @sample 40000 */
    own: Dollars;
    /** Pay that has Social Security tax taken out
     *  @sample 30000 */
    wages: Dollars;
    /** Adjustments to income
     *  @sample 0 */
    adjustments: Dollars;
    /** Itemized deductions, if they’re more than the standard one
     *  @sample 0 */
    itemized: Dollars;
    /** Cash gifts to charity, if you don’t itemize
     *  @sample 0 */
    gifts: Dollars;
    /** The deduction for business income, and any on Schedule 1-A
     *  @sample 0 */
    otherDeductions: Dollars;
    /** Credits
     *  @sample 0 */
    credits: Dollars;
    /** Other taxes
     *  @sample 0 */
    otherTaxes: Dollars;
    /** Refundable credits
     *  @sample 0 */
    refundable: Dollars;
    /** Tax your employer will withhold
     *  @sample 2000 */
    withheld: Dollars;
  };
  /** Last year */
  last: {
    /** Your total tax for 2025
     *  @sample 9000 */
    tax: Dollars;
    /** Your adjusted gross income for 2025
     *  @sample 66000 */
    income: Dollars;
    /** An overpayment you’re applying to this payment
     *  @sample 0 */
    applied: Dollars;
  };
  /** The sums */
  sums: {
    /** Self-employment income that’s taxed
     *  @compute max(0, expect.own * 0.9235) */
    net: Dollars;
    /** Self-employment tax
     *  @compute net * 0.029 + min(net, max(0, 184500 - expect.wages)) * 0.124 */
    selfEmployment: Dollars;
    /** Adjusted gross income
     *  @compute expect.income + expect.own - expect.adjustments - selfEmployment / 2 */
    income: Dollars;
    /** Deductions
     *  @compute (expect.itemized > 0 ? expect.itemized : (filing === 'Married filing jointly' ? 32200 : filing === 'Head of household' ? 24150 : 16100) + min(expect.gifts, filing === 'Married filing jointly' ? 2000 : 1000)) + expect.otherDeductions */
    deductions: Dollars;
    /** Taxable income
     *  @compute max(0, income - deductions) */
    taxable: Dollars;
    /** Income tax
     *  @compute filing === 'Married filing jointly' ? marginal(joint, taxable) : filing === 'Head of household' ? marginal(head, taxable) : filing === 'Single' ? marginal(single, taxable) : marginal(separate, taxable) */
    tax: Dollars;
    /** Total for 2026
     *  @compute max(0, max(0, tax - expect.credits) + selfEmployment + expect.otherTaxes - expect.refundable) */
    total: Dollars;
    /** What you have to pay during the year
     *  @help The smaller of 90% of this year’s tax and all of last year’s, or 110% if you earned more.
     *  @compute min(total * 0.9, last.tax * (last.income > (filing === 'Married filing separately' ? 75000 : 150000) ? 1.1 : 1)) */
    required: Dollars;
    /** Do you have to make payments?
     *  @compute required > expect.withheld && total - expect.withheld >= 1000 */
    needed: boolean;
    /** Each of four payments
     *  @compute needed ? max(0, (required - expect.withheld) / 4 - last.applied) : 0 */
    each: Dollars;
  };
  /** Which payment is this for? */
  payment: 'April 15, 2026' | 'June 15, 2026' | 'September 15, 2026' | 'January 15, 2027';
};
`;
