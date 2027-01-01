/**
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

type Often = 'Hourly' | 'Weekly' | 'Every 2 weeks' | 'Twice a month' | 'Monthly' | 'Yearly';
