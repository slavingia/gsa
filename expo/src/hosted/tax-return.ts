/**
 * Form 1040 for 2026 with its figures worked out by the IRS's own rules, through its Fact Graph. It is behind the
 * `taxReturns` flag. America files no return: this ends as a PDF with the figures on it, to copy and to sign in ink.
 * The IRS wrote the rules for its withholding estimator, so a question nobody asks here counts as zero.
 */
export const IRS_RETURN = `/**
 * Work out your 2026 tax return
 * @form IRS Form 1040
 * @finish ink
 * @facts irs-2026
 * @due The return is due April 15, 2027.
 * @without the schedules themselves, state tax, depreciation, tests a
 * dependent has to meet beyond age and home, Social Security paid for part of the year, the premium tax credit and clean energy credits
 */
type TaxReturn = {
  /** About you */
  you: {
    name: FullName;
    /** @fact /primaryFilerAge65OrOlder: born < '1962-01-02'
     *  @fact /primaryTaxpayerElectsForSeniorDeduction: born < '1962-01-02'
     *  @fact /primaryFilerAge25OrOlderForEitc: born < '2002-01-02'
     *  @fact /overrideDate: '2026-12-31' */
    born: BirthDate;
    address: MailingAddress;
    /** Are you legally blind?
     *  @fact /primaryFilerIsBlind */
    blind: boolean;
    /** Can someone else claim you as a dependent?
     *  @fact /primaryFilerIsClaimedOnAnotherReturn */
    claimed: boolean;
  };
  /** How are you filing? */
  filing: {
    /** What’s your filing status?
     *  @fact /filingStatus: status === 'Single' ? 'single' : status === 'Married filing jointly' ? 'marriedFilingJointly' : status === 'Married filing separately' ? 'marriedFilingSeparately' : status === 'Head of household' ? 'headOfHousehold' : 'qualifiedSurvivingSpouse' */
    status: 'Single' | 'Married filing jointly' | 'Married filing separately' | 'Head of household' | 'Qualifying surviving spouse';
    /** What’s your spouse’s name?
     *  @when status === 'Married filing jointly' */
    spouse: SpouseName;
    /** When was your spouse born?
     *  @when status === 'Married filing jointly'
     *  @sample 02/09/1989
     *  @fact /secondaryFilerAge65OrOlder: spouseBorn < '1962-01-02'
     *  @fact /secondaryTaxpayerElectsForSeniorDeduction: spouseBorn < '1962-01-02'
     *  @fact /secondaryFilerAge25OrOlderForEitc: spouseBorn < '2002-01-02' */
    spouseBorn: Date;
    /** Is your spouse legally blind?
     *  @when status === 'Married filing jointly'
     *  @fact /secondaryFilerIsBlind */
    spouseBlind: boolean;
    /** Can someone else claim your spouse as a dependent?
     *  @when status === 'Married filing jointly'
     *  @fact /secondaryFilerIsClaimedOnAnotherReturn */
    spouseClaimed: boolean;
    /** Did you live with your spouse at any time in 2026?
     *  @when status === 'Married filing separately'
     *  @fact /isMFSLivedTogether */
    together: boolean;
    /** Is your spouse listing deductions instead of taking the standard one?
     *  @when status === 'Married filing separately'
     *  @help If one of you does, the other has to.
     *  @fact /wantsStandardDeduction: !spouseLists */
    spouseLists: boolean;
  };
  /** Anyone else you support?
   *  @fact /primaryFilerIsClaimingDependents: count(dependents) > 0
   *  @fact /ctcEligibleDependents: sum(dependents.child)
   *  @fact /odcEligibleDependents: count(dependents) - sum(dependents.child)
   *  @fact /eitcQualifyingChildren: sum(dependents.earned) */
  dependents: {
    name: ChildName;
    born: ChildBirthDate;
    /** Did they live with you for more than half of 2026? */
    home: boolean;
    /** Were they a full-time student in 2026?
     *  @when born > '2002-12-31' && born <= '2007-12-31' */
    student: boolean;
    /** Counts for the child tax credit
     *  @compute home && born > '2009-12-31' ? 1 : 0 */
    child: number;
    /** Counts for the earned income credit
     *  @compute home && (born > '2007-12-31' || student) ? 1 : 0 */
    earned: number;
  }[];
  /** Did you have a job in 2026?
   *  @each job
   *  @fact /jobs */
  jobs: {
    /** Whose job was it?
     *  @when filing.status === 'Married filing jointly'
     *  @fact /jobs/#/filerAssignment: whose === 'My spouse’s' ? 'spouse' : 'self' */
    whose: 'Mine' | 'My spouse’s';
    /** Who was the employer?
     *  @sample Sample Resort */
    employer: string;
    /** Wages, box 1 of the W-2
     *  @sample 74820
     *  @fact /jobs/#/yearToDateIncome
     *  @fact /jobs/#/writableStartDate: '2026-01-01'
     *  @fact /jobs/#/writableEndDate: '2026-01-15' */
    wages: Dollars;
    /** Federal tax withheld, box 2
     *  @sample 6200
     *  @fact /jobs/#/yearToDateWithholding */
    withheld: Dollars;
    /** How much of it was tips?
     *  @sample 0
     *  @fact /jobs/#/qualifiedTipIncome */
    tips: Dollars;
    /** How much was overtime, at time and a half?
     *  @help The whole of the overtime pay, not only the extra half.
     *  @sample 0
     *  @fact /jobs/#/overtimeCompensationTotal */
    overtime: Dollars;
  }[];
  /** Did you work for yourself in 2026?
   *  @each business
   *  @fact /selfEmploymentSources */
  business: {
    /** Whose business is it?
     *  @when filing.status === 'Married filing jointly'
     *  @fact /selfEmploymentSources/#/filerAssignment: whose === 'My spouse’s' ? 'spouse' : 'self' */
    whose: 'Mine' | 'My spouse’s';
    /** What did it take in?
     *  @sample 18400
     *  @fact /selfEmploymentSources/#/grossIncome */
    gross: Dollars;
    /** What did it cost to run?
     *  @sample 3100
     *  @fact /selfEmploymentSources/#/workRelatedExpenses */
    costs: Dollars;
  }[];
  /** Did you have any other income?
   *  @help Interest, investments, retirement, rent or unemployment. */
  other: false | {
    /** Taxable interest
     *  @sample 140
     *  @fact /taxableInterestIncome */
    interest: Dollars;
    /** Ordinary dividends
     *  @sample 0 */
    dividends: Dollars;
    /** How much of those dividends was qualified?
     *  @rule qualified <= dividends: Qualified dividends are part of the ordinary ones, so they can’t be more.
     *  @sample 0
     *  @fact /ordinaryDividendsIncome: dividends - qualified
     *  @fact /qualifiedDividendsIncome */
    qualified: Dollars;
    /** Gain on things held more than a year
     *  @sample 0
     *  @fact /longTermCapitalGainsIncome */
    longGain: Dollars;
    /** Gain on things held a year or less
     *  @sample 0
     *  @fact /shortTermCapitalGainsIncome */
    shortGain: Dollars;
    /** Taxable money from a pension or an IRA
     *  @sample 0
     *  @fact /preTaxRetirementAccountIncome */
    retirement: Dollars;
    /** Unemployment benefits
     *  @sample 0
     *  @fact /unemploymentIncome */
    unemployment: Dollars;
    /** Rent, after costs
     *  @sample 0
     *  @fact /rentalIncome */
    rent: Dollars;
  };
  /** Did Social Security pay you all year?
   *  @help Retirement, survivor or disability benefits. Not SSI.
   *  @each benefit
   *  @fact /socialSecuritySources */
  benefits: {
    /** Whose benefit is it?
     *  @when filing.status === 'Married filing jointly'
     *  @fact /socialSecuritySources/#/filerAssignment: whose === 'My spouse’s' ? 'spouse' : 'self' */
    whose: 'Mine' | 'My spouse’s';
    /** How much was it a month, before anything was taken out?
     *  @sample 1900
     *  @fact /socialSecuritySources/#/monthlyIncome
     *  @fact /socialSecuritySources/#/startDate: '2026-01-01'
     *  @fact /socialSecuritySources/#/endDate: '2026-12-31'
     *  @fact /socialSecuritySources/#/withheldRate: 'zero' */
    month: Dollars;
  }[];
  /** Did you pay for anything that lowers your tax?
   *  @help A mortgage, state taxes, gifts, student loans, child care or school. */
  paid: false | {
    /** Mortgage interest
     *  @sample 0
     *  @fact /qualifiedMortgageInterestAndInvestmentInterestExpenses */
    mortgage: Dollars;
    /** State and local taxes
     *  @sample 3900
     *  @fact /stateAndLocalTaxPayments */
    state: Dollars;
    /** Medical and dental costs
     *  @sample 0
     *  @fact /medicalAndDentalExpenses */
    medical: Dollars;
    /** Gifts of cash to charity
     *  @sample 600
     *  @fact /cashCharitableContributions
     *  @fact /nonItemizerCharitableContributionDeductionAmount */
    gifts: Dollars;
    /** Interest on student loans
     *  @sample 0
     *  @fact /studentLoanInterestAmount */
    studentLoan: Dollars;
    /** Interest on a loan for a new car put together in the U.S.
     *  @sample 0
     *  @fact /personalVehicleLoanInterestAmount */
    carLoan: Dollars;
    /** Money you put in a traditional IRA, as far as it’s deductible
     *  @sample 0
     *  @fact /deductionForTraditionalIRAContribution */
    ira: Dollars;
    /** Child or dependent care so you could work
     *  @sample 0
     *  @fact /cdccQualifyingExpenses */
    care: Dollars;
    /** How many people was that care for?
     *  @when care > 0
     *  @min 1
     *  @max 10
     *  @sample 1
     *  @fact /cdccQualifyingPersons */
    caredFor: number;
  };
  /** Federal tax withheld from anything besides a job
   *  @help A pension, Social Security, unemployment or a bank.
   *  @sample 0
   *  @fact /otherIncomeWithholding */
  withheld: Dollars;
  /** Estimated tax you paid during the year
   *  @sample 0
   *  @fact /totalEstimatedTaxesPaid */
  estimated: Dollars;
  /** What the IRS’s rules make of it */
  result: {
    /** Total income, line 9
     *  @compute fact('/incomeTotal') */
    income: Dollars;
    /** Adjusted gross income, line 11
     *  @compute fact('/agi') */
    agi: Dollars;
    /** Standard or itemized deduction, line 12
     *  @compute fact('/standardOrItemizedDeduction') */
    deduction: Dollars;
    /** Taxable income, line 15
     *  @compute fact('/taxableIncome') */
    taxable: Dollars;
    /** Total tax, line 24
     *  @compute round(fact('/totalTax')) */
    tax: Dollars;
    /** Earned income credit
     *  @compute round(fact('/earnedIncomeCredit')) */
    eitc: Dollars;
    /** Payments and refundable credits, line 33
     *  @compute round(fact('/totalPayments') + fact('/totalEndOfYearProjectedWithholding')) */
    payments: Dollars;
    /** Refund, line 34
     *  @compute max(0, payments - tax) */
    refund: Dollars;
    /** Amount you owe, line 37
     *  @compute max(0, tax - payments) */
    owed: Dollars;
  };
};
`;
