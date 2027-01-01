/**
 * File your federal tax return
 * @form IRS Form 1040
 * @omb 1545-0074
 * @sign Under penalties of perjury, I
 * declare that I have examined this return and, to the
 * best of my knowledge and belief, it is true, correct,
 * and complete.
 * @signer Spouse: filing.spouse when filing.status === 'Married filing jointly'
 * @due April 15, 2027
 * @table single 0 0.10, 12400 0.12, 50400 0.22, 105700 0.24, 201775 0.32, 256225 0.35, 640600 0.37
 * @table joint 0 0.10, 24800 0.12, 100800 0.22, 211400 0.24, 403550 0.32, 512450 0.35, 768700 0.37
 * @table head 0 0.10, 17700 0.12, 67450 0.22, 105700 0.24, 201750 0.32, 256200 0.35, 640600 0.37
 * @without married filing separately, every schedule,
 * the earned income credit, the deductions for tips, overtime and people over 65, capital gains, retirement income,
 * Social Security, blindness, self-employment, the extra taxes on pay and investments over $200,000 and the tests a dependent has to meet
 */
type IndividualTaxReturn = {
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
  };
  /** How are you filing? */
  filing:
    | { status: 'Single' | 'Head of household' }
    | {
        status: 'Married filing jointly';
        spouse: SpouseName;
        spouseSSN: PersonSSN;
        /** When was your spouse born?
         *  @sample 02/09/1989 */
        spouseBorn: Date;
      };
  /** Did you get, sell or trade digital assets in 2026? */
  digitalAssets: boolean;
  /** Anyone else you support? */
  dependents: {
    name: ChildName;
    born: ChildBirthDate;
    number: PersonSSN;
    /** One for each child under 17 at the end of 2026
     *  @compute born > '2009-12-31' ? 1 : 0 */
    under17: number;
  }[];
  /** Another job in 2026?
   *  @min 1 */
  jobs: {
    /** Who did you work for?
     *  @sample Sample Resort */
    employer: string;
    ein: EIN;
    /** Wages, box 1
     *  @sample 74820 */
    wages: Dollars;
    /** Federal tax withheld, box 2
     *  @sample 6200 */
    withheld: Dollars;
  }[];
  /** Taxable interest
   *  @sample 140 */
  interest: Dollars;
  /** The sums */
  sums: {
    /** Wages
     *  @compute round(sum(jobs.wages)) */
    wages: Dollars;
    /** Total income, which here is the adjusted gross income
     *  @compute wages + round(interest) */
    income: Dollars;
    /** Standard deduction
     *  @compute filing.status === 'Married filing jointly' ? 32200 + (you.born < '1962-01-02' ? 1650 : 0) + (filing.spouseBorn < '1962-01-02' ? 1650 : 0) : (filing.status === 'Single' ? 16100 : 24150) + (you.born < '1962-01-02' ? 2050 : 0) */
    deduction: Dollars;
    /** Taxable income
     *  @compute max(0, income - deduction) */
    taxable: Dollars;
    /** What the Tax Table works from: the middle of its row
     *  @compute taxable >= 100000 ? taxable : taxable >= 3000 ? floor(taxable / 50) * 50 + 25 : taxable >= 25 ? floor(taxable / 25) * 25 + 12.5 : taxable >= 15 ? 20 : taxable >= 5 ? 10 : 0 */
    row: Dollars;
    /** Tax
     *  @compute round(filing.status === 'Married filing jointly' ? marginal(joint, row) : filing.status === 'Single' ? marginal(single, row) : marginal(head, row)) */
    tax: Dollars;
    /** Children under 17
     *  @compute sum(dependents.under17) */
    children: number;
    /** Child tax credit and credit for other dependents, before limits
     *  @compute max(0, children * 2200 + (count(dependents) - children) * 500 - 50 * ceil(max(0, income - (filing.status === 'Married filing jointly' ? 400000 : 200000)) / 1000)) */
    credit: Dollars;
    /** Credit used against the tax
     *  @compute min(tax, credit) */
    used: Dollars;
    /** Tax after credits
     *  @compute tax - used */
    total: Dollars;
    /** Tax withheld
     *  @compute round(sum(jobs.withheld)) */
    withheld: Dollars;
    /** Additional child tax credit
     *  @compute min(min(credit - used, children * 1700), round(0.15 * max(0, wages - 2500))) */
    additional: Dollars;
    /** Refund
     *  @compute max(0, withheld + additional - total) */
    refund: Dollars;
    /** Amount you owe
     *  @compute max(0, total - withheld - additional) */
    owed: Dollars;
  };
  /** Where should the IRS send a refund?
   *  @when sums.refund > 0 */
  refundTo?: BankAccount;
  /** Someone to call about this return? */
  designee: false | { name: PersonName; phone: Phone };
};
