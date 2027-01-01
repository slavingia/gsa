/**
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
