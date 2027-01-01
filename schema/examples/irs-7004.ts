/**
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
