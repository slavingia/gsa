/**
 * File for unemployment
 * @form North Carolina Form NCUI 500
 * @sign I register for work and claim unemployment benefits. I certify, under penalty of perjury, that my answers are
 * correct, that I am unemployed, and that I will accept suitable work. I authorize my former employers to release
 * information about my claim.
 * @without the interviewer’s own section, and the work history a state asks for online
 */
type InitialClaim = {
  name: FullName;
  socialSecurityNumber: SocialSecurityNumber;
  address: MailingAddress;
  phone: Phone;
  /** Are you a U.S. citizen? */
  citizen: false | true;
  /** What’s your work permit number?
   *  @when !citizen
   *  @sample 000000000 */
  permit: string;
  /** Your last job */
  last: {
    /** Who did you work for?
     *  @sample Sample Resort */
    employer: string;
    address: Address;
    /** When did you start?
     *  @sample 04/02/2023 */
    from: Date;
    /** When did you stop?
     *  @sample 12/18/2026 */
    to: Date;
    /** Why did it end? */
    reason: 'Laid off, no work' | 'Quit' | 'Fired' | 'Hours cut' | 'Other';
  };
  /** In the past two years, did you work for the federal government as a civilian? */
  federal: boolean;
  /** In the past two years, did you work in another state? */
  otherState: boolean;
  /** Have you applied for or do you get a disability payment? */
  disability: boolean;
  /** Have you turned down work since you lost your job? */
  refused: boolean;
  /** Have you filed for unemployment under another law? */
  elsewhere: false | { /** Where? */ where: State };
  /** Did you get, or will you get, separation pay? */
  separationPay: false | { /** How much? */ amount: Dollars; from: Date; to: Date };
  /** Have you applied for or do you get a pension? */
  pension: false | { /** From when? */ from: Date };
};
