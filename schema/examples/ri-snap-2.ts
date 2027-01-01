/**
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

type Often = 'Hourly' | 'Weekly' | 'Every 2 weeks' | 'Twice a month' | 'Monthly' | 'Yearly';
