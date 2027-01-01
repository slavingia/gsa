/**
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
