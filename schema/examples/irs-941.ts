/**
 * Report a quarter’s payroll taxes
 * @form IRS Form 941
 * @omb 1545-0029
 * @sign Under penalties of perjury, I declare that I have examined this return, including accompanying schedules and
 * statements, and to the best of my knowledge and belief, it is true, correct, and complete.
 * @due April 30, July 31, October 31 and January 31, for the quarter that ended the month before
 * @rule deposits.how === 'Less than $2,500 this quarter or last quarter' || round((months.first + months.second + months.third) * 100) === round(sums.total * 100): The three months have to add up to the total tax.
 * @without a semiweekly depositor’s Schedule B, the research credit on Form 8974, an aggregate filer’s Schedule R, a third-party designee’s PIN and a paid preparer
 */
type QuarterlyReturn = {
  /** About the business */
  business: {
    /** What’s its legal name?
     *  @sample Sample Bakery LLC */
    name: string;
    /** Does it trade under another name?
     *  @sample Ogden Loaves */
    tradeName?: string;
    ein: EIN;
    address: Address;
  };
  /** Which quarter? */
  quarter: 'January to March' | 'April to June' | 'July to September' | 'October to December';
  /** Of which year?
   *  @min 2026
   *  @sample 2026 */
  year: Year;
  /** What you paid */
  paid: {
    /** How many people did you pay?
     *  @help Count the pay period with the 12th of the quarter’s last month in it.
     *  @min 0
     *  @sample 4 */
    people: number;
    /** Wages, tips and other pay
     *  @sample 30000 */
    wages: Dollars;
    /** Federal income tax you withheld
     *  @sample 2400 */
    withheld: Dollars;
  };
  /** Is any of that pay subject to Social Security or Medicare tax? */
  subject: false | {
    /** Social Security wages
     *  @help Stop at $184,500 a person for 2026.
     *  @sample 30000 */
    socialSecurityWages: Dollars;
    /** Social Security tips
     *  @sample 0 */
    socialSecurityTips: Dollars;
    /** Medicare wages and tips
     *  @help There’s no limit on these.
     *  @sample 30000 */
    medicareWages: Dollars;
    /** Pay over $200,000 to one person
     *  @help It has the Additional Medicare Tax.
     *  @sample 0 */
    additionalWages: Dollars;
  };
  /** Any adjustments? */
  adjustments: false | {
    /** Tax on tips nobody reported, from an IRS notice
     *  @sample 0 */
    unreportedTips: Dollars;
    /** Fractions of cents
     *  @min -1000
     *  @sample 0 */
    fractions: Dollars;
    /** Sick pay
     *  @min -1000000000
     *  @max 0
     *  @sample 0 */
    sickPay: Dollars;
    /** Tips and group-term life insurance
     *  @min -1000000000
     *  @max 0
     *  @sample 0 */
    tipsAndInsurance: Dollars;
  };
  /** What did you deposit for this quarter?
   *  @help Count anything carried over from the last one.
   *  @sample 6990 */
  deposited: Dollars;
  /** The sums */
  sums: {
    /** Social Security and Medicare taxes
     *  @compute round(subject.socialSecurityWages * 12.4) / 100 + round(subject.socialSecurityTips * 12.4) / 100 + round(subject.medicareWages * 2.9) / 100 + round(subject.additionalWages * 0.9) / 100 */
    socialSecurityAndMedicare: Dollars;
    /** Total taxes before adjustments
     *  @compute paid.withheld + socialSecurityAndMedicare + adjustments.unreportedTips */
    before: Dollars;
    /** Total taxes
     *  @compute max(0, before + adjustments.fractions + adjustments.sickPay + adjustments.tipsAndInsurance) */
    total: Dollars;
    /** Balance due
     *  @compute max(0, total - deposited) */
    balance: Dollars;
    /** Overpayment
     *  @compute max(0, deposited - total) */
    overpayment: Dollars;
  };
  /** What should happen to the overpayment?
   *  @when sums.overpayment >= 1 */
  overpaid: { how: 'Apply it to the next return' } | { how: 'Send a refund'; /** Where? */ to: BankAccount };
  /** Your deposits */
  deposits: {
    /** How much tax was there?
     *  @rule deposits.how !== 'Less than $2,500 this quarter or last quarter' || sums.total < 100000: With $100,000 or more in tax, you have to show when you owed it. */
    how: 'Less than $2,500 this quarter or last quarter' | 'More, and I deposit every month';
  };
  /** The tax you owed for each month
   *  @when deposits.how === 'More, and I deposit every month' */
  months: {
    /** First month
     *  @sample 2330 */
    first: Dollars;
    /** Second month
     *  @sample 2330 */
    second: Dollars;
    /** Third month
     *  @sample 2330 */
    third: Dollars;
  };
  /** Has the business closed or stopped paying wages? */
  closed: false | {
    /** What was the last day you paid wages?
     *  @sample 09/30/2026 */
    on: Date;
  };
  /** Are you a seasonal employer who doesn’t file every quarter? */
  seasonal: boolean;
  /** Who signs? */
  signer: {
    name: FullName;
    /** What’s your title?
     *  @sample Owner */
    title: string;
    phone: Phone;
  };
};
