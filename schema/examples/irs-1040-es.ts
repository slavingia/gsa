/**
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
