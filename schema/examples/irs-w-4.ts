/**
 * Tell your employer what to withhold
 * @form IRS Form W-4
 * @omb 1545-0074
 * @sign Under penalties of perjury, I
 * declare that this certificate, to the
 * best of my knowledge and belief, is
 * true, correct, and complete.
 * @signer Employer: employer.contact
 * @without the worksheets for two jobs
 * and for deductions
 */
type WithholdingCertificate = {
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    socialSecurityNumber: SocialSecurityNumber;
  };
  /** How do you file your taxes? */
  filing:
    | 'Single, or married filing separately'
    | 'Married filing jointly, or surviving spouse'
    | 'Head of household';
  /** Are you exempt from withholding? */
  exempt: boolean;
  /** Your household
   *  @when !exempt */
  household: {
    /** Do you and your spouse hold two
     *  jobs in all, with similar pay? */
    twoJobs: boolean;
    /** How many children under 17?
     *  @min 0
     *  @sample 2 */
    children: number;
    /** How many other dependents?
     *  @min 0
     *  @sample 0 */
    others: number;
    /** Claimed for dependents
     *  @compute children * 2300 + others * 500 */
    claimed: Dollars;
    /** Other income this year, not from
     *  a job?
     *  @sample 0 */
    otherIncome: Dollars;
    /** Deductions beyond the standard
     *  one?
     *  @sample 0 */
    deductions: Dollars;
    /** Anything extra to withhold from
     *  each paycheck?
     *  @sample 25 */
    extra: Dollars;
  };
  /** For the employer
   *  @by Employer */
  employer: {
    /** Who is filling this in? */
    contact: PersonName;
    /** What’s the company’s name?
     *  @sample Sample Resort */
    name: string;
    address: Address;
    /** What was the first day of work?
     *  @sample 01/04/2027 */
    firstDay: Date;
    ein: EIN;
  };
};
