/**
 * Report a year’s federal unemployment tax
 * @form IRS Form 940
 * @omb 1545-0028
 * @sign Under penalties of perjury, I declare that I have examined this return, including accompanying schedules and
 * statements, and to the best of my knowledge and belief, it is true, correct, and complete, and that no part of any payment made to a state unemployment fund claimed as a credit was, or is to be, deducted from the payments made to employees.
 * @due February 1, 2027, or February 10 if you deposited all the tax on time
 * @rule pay.exempt + pay.over <= pay.total: You can’t leave out more than you paid.
 * @rule round(sum(states.wages) * 100) <= round(sums.taxable * 100): The states’ wages can’t be more than the taxable wages.
 * @rule sums.total <= 500 || round((quarters.first + quarters.second + quarters.third + quarters.fourth) * 100) === round(sums.total * 100): The four quarters have to add up to the total tax.
 * @without the worksheet for state tax paid late or on only some wages (line 10), an aggregate filer’s Schedule R, a third-party designee’s PIN and a paid preparer
 */
type UnemploymentReturn = {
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
  /** Does any of this apply? */
  kind?: ('It corrects a return I sent' | 'I took over another employer’s business' | 'I paid no employees in 2026' | 'The business closed or stopped paying wages')[];
  /** Pay in 2026 */
  pay: {
    /** Everything you paid employees
     *  @sample 100000 */
    total: Dollars;
    /** Pay that’s exempt from this tax
     *  @sample 0 */
    exempt: Dollars;
    /** Pay over $7,000 to each person
     *  @help Leave out what you counted as exempt.
     *  @sample 72000 */
    over: Dollars;
  };
  /** What was exempt?
   *  @when pay.exempt > 0 */
  exemptFor: ('Fringe benefits' | 'Group-term life insurance' | 'Retirement or pension' | 'Dependent care' | 'Other')[];
  /** Was all of the taxable pay left out of state unemployment tax? */
  noStateTax: boolean;
  /** Another state where you paid unemployment tax?
   *  @help Give the wages subject to the federal tax in each.
   *  @min 1
   *  @max 56 */
  states: {
    state: State;
    /** Taxable wages there
     *  @sample 28000 */
    wages: Dollars;
    /** Credit reduction
     *  @compute state === 'California' && !noStateTax ? wages * 0.015 : 0 */
    reduction: Dollars;
  }[];
  /** What did you deposit for the year?
   *  @sample 168 */
  deposited: Dollars;
  /** The sums */
  sums: {
    /** Taxable wages
     *  @compute max(0, pay.total - pay.exempt - pay.over) */
    taxable: Dollars;
    /** Tax before adjustments
     *  @compute taxable * 0.006 */
    before: Dollars;
    /** Added because no state tax was paid
     *  @compute noStateTax ? taxable * 0.054 : 0 */
    added: Dollars;
    /** Added for a state that owes the federal government
     *  @compute sum(states.reduction) */
    reduction: Dollars;
    /** Total tax
     *  @compute before + added + reduction */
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
  /** The tax you owed for each quarter
   *  @when sums.total > 500 */
  quarters: {
    /** January to March */
    first: Dollars;
    /** April to June */
    second: Dollars;
    /** July to September */
    third: Dollars;
    /** October to December
     *  @help Any credit reduction goes here. */
    fourth: Dollars;
  };
  /** Who signs? */
  signer: {
    name: FullName;
    /** What’s your title?
     *  @sample Owner */
    title: string;
    phone: Phone;
  };
};
