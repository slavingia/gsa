// Tax returns, all of them off (Sahil, 2027-01-01: “I mean tax returns should be off as a form completely under a flag”).
// No screen, published file or count of what this format holds has one. The five here are kept with their tests, which
// hold the brackets, tables and credits. tax-return.ts is the one the `taxReturns` flag shows.

const PERJURY = ` * @sign Under penalties of perjury, I declare that I have examined this return, including accompanying schedules and
 * statements, and to the best of my knowledge and belief, it is true, correct, and complete`;

/**
 * Form 1040 for 2026, for someone with wages, interest, children and the standard deduction. It is here to show that the
 * schema holds a tax return: brackets, the Tax Table's rounding, a credit that fades out and one that is paid back.
 * It is off with the rest.
 */
export const IRS_1040 = `/**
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
     *  @compute countChildren */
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
`.replace('@compute countChildren', '@compute sum(dependents.under17)').replace(`    number: PersonSSN;
  }[];`, `    number: PersonSSN;
    /** One for each child under 17 at the end of 2026
     *  @compute born > '2009-12-31' ? 1 : 0 */
    under17: number;
  }[];`);

/** Form 1040-ES for 2026: its worksheet, and the slip that goes with a payment. */
export const IRS_ESTIMATED = `/**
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
`;

/** Form 941 as revised in March 2026. Every quarter, from every employer with a payroll. */
export const IRS_QUARTERLY = `/**
 * Report a quarter’s payroll taxes
 * @form IRS Form 941
 * @omb 1545-0029
${PERJURY}.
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
`;

/** Form 940 for 2026, with its Schedule A. California was the one credit reduction state the IRS named for 2026. */
export const IRS_UNEMPLOYMENT = `/**
 * Report a year’s federal unemployment tax
 * @form IRS Form 940
 * @omb 1545-0028
${PERJURY}, and that no part of any payment made to a state unemployment fund claimed as a credit was, or is to be, deducted from the payments made to employees.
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
`;

/** Form 2290, July 2026, for July 2026 to June 2027. The IRS's tables round a part year to the cent, and take a logging truck's three quarters from that, dropping what is left. */
export const IRS_HEAVY_VEHICLE = `/**
 * Pay the tax on heavy trucks
 * @form IRS Form 2290
 * @omb 1545-0143
${PERJURY}.
 * @due The last day of the month after the month the trucks were first used
 * @rule count(trucks) > 0 || count(suspended) > 0: Add at least one truck.
 * @rule credits <= tax: The credits can’t be more than the tax.
 * @notice A truck of less than 55,000 pounds isn’t taxed. Trucks first used in different months go on different returns.
 * @without tax on a truck whose weight went up (line 3), correcting a VIN, a third-party designee’s PIN, a paid preparer and the payment
 */
type HeavyVehicleReturn = {
  /** About the business */
  business: {
    /** What’s its name?
     *  @sample Sample Hauling LLC */
    name: string;
    /** What’s its EIN?
     *  @help The IRS doesn’t take a Social Security number here. */
    ein: EIN;
    address: Address;
    /** Is this a new address? */
    moved: boolean;
  };
  /** When were the trucks first used on public highways? */
  firstUsed: 'July 2026' | 'August 2026' | 'September 2026' | 'October 2026' | 'November 2026' | 'December 2026' | 'January 2027' | 'February 2027' | 'March 2027' | 'April 2027' | 'May 2027' | 'June 2027';
  /** Months of tax
   *  @compute firstUsed === 'July 2026' ? 12 : firstUsed === 'August 2026' ? 11 : firstUsed === 'September 2026' ? 10 : firstUsed === 'October 2026' ? 9 : firstUsed === 'November 2026' ? 8 : firstUsed === 'December 2026' ? 7 : firstUsed === 'January 2027' ? 6 : firstUsed === 'February 2027' ? 5 : firstUsed === 'March 2027' ? 4 : firstUsed === 'April 2027' ? 3 : firstUsed === 'May 2027' ? 2 : 1 */
  months: number;
  /** Another truck to pay for? */
  trucks: {
    /** What’s the VIN?
     *  @min 17
     *  @max 17
     *  @sample 00SAMPLE000000001 */
    vin: string;
    /** What does it weigh, loaded?
     *  @help In pounds, with any trailer it usually pulls.
     *  @min 55000
     *  @sample 80000 */
    weight: number;
    /** Is it used only for logging? */
    logging: boolean;
    /** Tax for a full year, before logging
     *  @compute min(550, 100 + 22 * ceil((weight - 55000) / 1000)) */
    yearly: Dollars;
    /** Tax
     *  @compute logging ? floor(round(yearly * 100 * months / 12) * 3 / 4) / 100 : yearly * months / 12 */
    tax: Dollars;
  }[];
  /** Another truck that will stay under the mileage limit?
   *  @help That’s 5,000 miles, or 7,500 for a farm truck. It isn’t taxed unless it goes over. */
  suspended: {
    /** What’s the VIN?
     *  @min 17
     *  @max 17
     *  @sample 00SAMPLE000000002 */
    vin: string;
    /** Is it a farm truck? */
    farm: boolean;
  }[];
  /** Did you have trucks under the limit on your last return? */
  before: false | {
    /** Did they all stay under it? */
    stayed: boolean;
    /** Which went over?
     *  @when !stayed
     *  @min 1
     *  @each VIN
     *  @sample 00SAMPLE000000003 */
    over: string[];
    /** Another one you sold? */
    sold: {
      /** What’s the VIN?
       *  @min 17
       *  @max 17
       *  @sample 00SAMPLE000000004 */
      vin: string;
      /** Who bought it?
       *  @sample Morgan Lee */
      buyer: string;
      /** When?
       *  @sample 05/01/2026 */
      on: Date;
    }[];
  };
  /** Total tax
   *  @compute sum(trucks.tax) */
  tax: Dollars;
  /** Any credits?
   *  @help For a truck that was sold, destroyed or stolen, or that stayed under the limit.
   *  @sample 0 */
  credits: Dollars;
  /** Balance due
   *  @compute max(0, tax - credits) */
  balance: Dollars;
  /** Is this your last return?
   *  @help Say yes if you no longer have trucks to report. */
  last: boolean;
  /** Can the IRS share the VINs and proof of payment with the Transportation Department, CBP and state DMVs? */
  consent: boolean;
  /** Who signs? */
  signer: {
    name: FullName;
    /** What’s your title?
     *  @sample Owner */
    title: string;
    phone: Phone;
  };
};
`;
