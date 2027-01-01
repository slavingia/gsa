// The forms businesses file most, as types, biggest first (Sahil, 2027-01-01: “Keep going expansively supporting 99.99%
// of forms by use”). Each was read on IRS.gov on January 1, 2027. docs/hosted-forms/coverage.md says from what.
// The returns among them (941, 940 and 2290) test the format. America files no tax return, so no screen offers one.

const PERJURY = ` * @sign Under penalties of perjury, I declare that I have examined this return, including accompanying schedules and
 * statements, and to the best of my knowledge and belief, it is true, correct, and complete`;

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

/** Form 7004, December 2025. The IRS's instructions say it needs no signature. */
export const IRS_BUSINESS_EXTENSION = `/**
 * Get more time to file a business return
 * @form IRS Form 7004
 * @omb 1545-0233
 * @due The day the return itself is due. This gives you more time to file, not to pay.
 * @notice The IRS says this form needs no signature.
 * @rule !(has(otherYear.from) && has(otherYear.to)) || otherYear.from < otherYear.to: The tax year has to end after it begins.
 */
type BusinessExtension = {
  /** About the business */
  business: {
    /** What’s its legal name?
     *  @sample Sample Bakery, Inc. */
    name: string;
    ein: EIN;
    address: Address;
  };
  /** Which return do you need more time for?
   *  @help One request covers one return. */
  return: '25: Form 1120-S' | '09: Form 1065' | '12: Form 1120' | '05: Form 1041, trust' | '04: Form 1041, estate other than a bankruptcy estate' | '03: Form 1041, bankruptcy estate' | '01: Form 706-GS(D)' | '02: Form 706-GS(T)' | '06: Form 1041-N' | '07: Form 1041-QFT' | '08: Form 1042' | '11: Form 1066' | '15: Form 1120-F' | '16: Form 1120-FSC' | '17: Form 1120-H' | '18: Form 1120-L' | '19: Form 1120-ND' | '20: Form 1120-ND, section 4951 taxes' | '21: Form 1120-PC' | '22: Form 1120-POL' | '23: Form 1120-REIT' | '24: Form 1120-RIC' | '26: Form 1120-SF' | '27: Form 3520-A' | '28: Form 8612' | '29: Form 8613' | '30: Form 8725' | '31: Form 8804' | '32: Form 8831' | '33: Form 8876' | '34: Form 1120-C' | '35: Form 8924' | '36: Form 8928' | '37: Form 708';
  /** Is it a foreign corporation with no office in the United States? */
  foreign: boolean;
  /** Is it the parent of a group that files one return together? */
  parent: false | {
    /** Another member of the group?
     *  @min 1 */
    members: {
      /** What’s it called?
       *  @sample Sample Flour, Inc. */
      name: string;
      address: Address;
      ein: EIN;
    }[];
  };
  /** Does it already get more time under Regulations section 1.6081-5?
   *  @help That’s for some businesses that are run from, or keep their books, outside the country. */
  abroad: boolean;
  /** Which tax year?
   *  @when !otherwise
   *  @min 2025
   *  @sample 2026 */
  calendarYear: Year;
  /** Is its tax year something other than the calendar year? */
  otherwise: boolean;
  /** Its tax year
   *  @when otherwise */
  otherYear: {
    /** When did it begin?
     *  @sample 07/01/2026 */
    from: Date;
    /** When does it end?
     *  @sample 06/30/2027 */
    to: Date;
  };
  /** Is the tax year shorter than 12 months? */
  short: false | {
    why: 'It’s the first return' | 'It’s the last return' | 'The accounting period changed' | 'It’s joining a group’s return' | 'Something else';
    /** What happened?
     *  @when why === 'Something else' */
    explain: LongText;
  };
  /** What do you think the total tax is?
   *  @sample 4000 */
  estimate: Dollars;
  /** Payments and refundable credits so far
   *  @sample 3000 */
  paid: Dollars;
  /** Balance due
   *  @help It’s due when the return is, even with more time to file.
   *  @compute max(0, estimate - paid) */
  balance: Dollars;
};
`;

/** Form 8868, December 2026, for a nonprofit's return. Its Part II needs no signature. */
export const IRS_NONPROFIT_EXTENSION = `/**
 * Get more time to file a nonprofit’s return
 * @form IRS Form 8868
 * @omb 1545-0047
 * @due The day the return itself is due. This gives you more time to file, not to pay.
 * @notice The IRS says this part of the form needs no signature.
 * @rule !(has(otherYear.from) && has(otherYear.to)) || otherYear.from < otherYear.to: The tax year has to end after it begins.
 * @without Part III, for Form 5330, and Form 8870, which has to be asked for on paper
 */
type NonprofitExtension = {
  /** About the organization */
  organization: {
    /** What’s its name?
     *  @sample Sample Food Bank */
    name: string;
    ein: EIN;
    address: Address;
    /** Does it have an office in the United States? */
    here: boolean;
  };
  /** Which return do you need more time for?
   *  @help One request covers one return. */
  return: '01: Form 990 or 990-EZ' | '04: Form 990-PF' | '05: Form 990-T, section 401(a) or 408(a) trust' | '06: Form 990-T, another trust' | '07: Form 990-T, corporation' | '15: Form 990-T, governmental entity' | '03: Form 4720, individual' | '09: Form 4720, other than an individual' | '08: Form 1041-A' | '10: Form 5227' | '11: Form 6069';
  /** Who keeps the books? */
  books: {
    name: PersonName;
    address: Address;
    phone: Phone;
  };
  /** Is this a group return? */
  group: false | {
    /** What’s the group exemption number?
     *  @min 1
     *  @max 9999
     *  @sample 1234 */
    number: number;
    /** Does this cover the whole group? */
    all: boolean;
    /** Another organization it covers?
     *  @when !all
     *  @min 1 */
    covers: {
      /** What’s it called?
       *  @sample Sample Food Bank of Ogden */
      name: string;
      address: Address;
      ein: EIN;
    }[];
  };
  /** Until when?
   *  @help Six months after the return is due, at most.
   *  @sample 11/15/2027 */
  until: Date;
  /** Is its tax year something other than the calendar year? */
  otherwise: boolean;
  /** Which tax year?
   *  @when !otherwise
   *  @min 2025
   *  @sample 2026 */
  calendarYear: Year;
  /** Its tax year
   *  @when otherwise */
  otherYear: {
    /** When did it begin?
     *  @sample 07/01/2026 */
    from: Date;
    /** When does it end?
     *  @sample 06/30/2027 */
    to: Date;
  };
  /** Is the tax year shorter than 12 months? */
  short: false | {
    why: 'It’s the first return' | 'It’s the last return' | 'The accounting period changed';
  };
  /** What do you think the tax is?
   *  @help Take off any nonrefundable credits. Most nonprofits owe none.
   *  @sample 0 */
  estimate: Dollars;
  /** Payments and refundable credits so far
   *  @sample 0 */
  paid: Dollars;
  /** Balance due
   *  @help It’s due when the return is, even with more time to file.
   *  @compute max(0, estimate - paid) */
  balance: Dollars;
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
