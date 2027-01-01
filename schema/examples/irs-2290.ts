/**
 * Pay the tax on heavy trucks
 * @form IRS Form 2290
 * @omb 1545-0143
 * @sign Under penalties of perjury, I declare that I have examined this return, including accompanying schedules and
 * statements, and to the best of my knowledge and belief, it is true, correct, and complete.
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
