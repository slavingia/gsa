// The forms businesses file most, as types, biggest first (Sahil, 2027-01-01: “Keep going expansively supporting 99.99%
// of forms by use”). Each was read on IRS.gov on January 1, 2027. docs/hosted-forms/coverage.md says from what.
// Their tax returns are in returns.ts, and off.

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
