/**
 * Apply for health coverage
 * @form Application for Health Coverage and Help Paying Costs (Short Form)
 * @omb 0938-1191
 * @sign I’m signing this application under penalty of perjury, which means I’ve provided true answers to all of the
 * questions to the best of my knowledge. I know I may be subject to penalties under federal law if I intentionally
 * provide false information.
 * @without naturalization and immigration document details, race, more than one employer’s address, and the life-change
 * questions in Appendix D
 */
type HealthCoverage = {
  /** Is the short form for you? */
  first: {
    /** I’m not offered coverage by an employer, I have no dependents and nobody claims me as one */
    shortForm: true;
  };
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    /** Which county do you live in?
     *  @sample Weber */
    county: string;
    phone: Phone;
    email?: Email;
    /** Which language do you prefer?
     *  @sample English */
    language: string;
    born: BirthDate;
    /** What’s your sex? */
    sex: 'Female' | 'Male';
    socialSecurityNumber: SocialSecurityNumber;
    /** Are you a U.S. citizen or national? */
    citizen: boolean;
    /** Do you have eligible immigration status?
     *  @when !citizen */
    eligibleStatus: boolean;
    /** Are you pregnant? */
    pregnant: false | {
      /** How many babies are expected?
       *  @min 1
       *  @sample 1 */
      babies: number;
    };
    /** Do you have a condition that limits what you can do, or live in a medical facility? */
    limits: boolean;
  };
  /** Another job?
   *  @max 10 */
  jobs: {
    /** Who do you work for?
     *  @sample Sample Resort */
    employer: string;
    /** What do you earn, before taxes?
     *  @sample 1400 */
    wages: Dollars;
    /** How often? */
    every: Often;
    /** How many hours a week?
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
  }[];
  /** Any other income this month? */
  other: { kind: 'Unemployment' | 'Pension' | 'Social Security' | 'Retirement accounts' | 'Alimony' | 'Farming or fishing' | 'Rent or royalties' | 'Self-employment' | 'Other'; /** How much? */ amount: Dollars; /** How often? */ every: Often }[];
  /** In the past year, did you do any of these? */
  changed: 'Changed jobs' | 'Stopped working' | 'Worked fewer hours' | 'None of these';
  /** Are you enrolled in coverage now? */
  covered: false | { /** Which? */ by: 'Medicaid' | 'CHIP' | 'Medicare' | 'TRICARE' | 'VA health care' | 'Peace Corps' | 'Other' };
  /** Did your state find you not eligible for Medicaid or CHIP in the past 90 days? */
  denied: false | { /** When? */ on: Date };
  /** How many years can the Marketplace use tax data to renew your help? */
  renewFor: '5 years' | '4 years' | '3 years' | '2 years' | '1 year' | 'Don’t use it';
};

type Often = 'Hourly' | 'Weekly' | 'Every 2 weeks' | 'Twice a month' | 'Monthly' | 'Yearly';
