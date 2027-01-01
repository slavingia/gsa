/**
 * Ask for a payment plan
 * @form IRS Form 9465
 * @omb 1545-0074
 * @sign I authorize the IRS to contact
 * third parties and to disclose my tax
 * information to them to process this
 * request and run the plan. If the
 * plan is approved, I agree to its
 * terms.
 * @signer Spouse: joint.spouse when joint
 * @without the bank account for direct
 * debit, the low-income checkbox, the
 * closed business’s number, a work
 * phone and a foreign address
 */
type PaymentPlanRequest = {
  /** Which tax form is this for?
   *  @sample 1040 */
  taxForm: string;
  /** Which tax years?
   *  @each Tax year
   *  @min 1
   *  @max 10 */
  years: Year[];

  /** About you */
  you: {
    yourName: FullName;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
    /** Is that address new since your
     *  last return? */
    newAddress: boolean;
    homePhone: Phone;
    /** Did you own a business that has
     *  closed? */
    closedBusiness: false | {
      /** What was it called?
       *  @sample Sample Bakery */
      name: string;
    };
  };

  /** Is this for a joint return? */
  joint: false | {
    spouse: SpouseName;
  };

  /** What you owe
   *  @rule payment <= total: The payment
   *  can’t be more than you owe. */
  owed: {
    /** How much do you owe on your
     *  return or notice?
     *  @sample 8400 */
    onReturn: Dollars;
    /** Any other balances due?
     *  @help Count any in a plan you
     *  already have.
     *  @sample 1200 */
    otherBalances: Dollars;
    /** Total you owe
     *  @compute onReturn + otherBalances */
    total: Dollars;
    /** How much are you paying with
     *  this request?
     *  @sample 600 */
    payment: Dollars;
    /** Left to pay
     *  @compute total - payment */
    balance: Dollars;
  };

  /** Your plan
   *  @rule !has(monthly) || monthly <= owed.balance:
   *  The monthly payment can’t be more
   *  than what’s left to pay. */
  plan: {
    /** How much can you pay each month?
     *  @help Leave it out and the IRS
     *  divides what’s left by 72 months.
     *  @sample 250 */
    monthly?: Dollars;
    /** Monthly payment
     *  @compute has(monthly) ? monthly : owed.balance / 72 */
    planned: Dollars;
    /** Which day of the month?
     *  @help The 28th at the latest.
     *  @min 1
     *  @max 28
     *  @sample 15 */
    day: number;
  };
};
