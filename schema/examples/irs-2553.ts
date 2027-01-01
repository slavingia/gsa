/**
 * Elect to be an S corporation
 * @form IRS Form 2553
 * @omb 1545-0123
 * @sign Under penalties of perjury, I
 * declare that I have examined this
 * election, and to the best of my
 * knowledge and belief, it contains
 * all the relevant facts, and they are
 * true, correct, and complete.
 * @signer Shareholder: shareholders.name
 * @rule sum(shareholders.percent) === 100:
 * The shareholders’ parts have to add
 * up to 100%.
 * @rule count(shareholders) <= 100:
 * An S corporation can have 100
 * shareholders at most.
 * @without a fiscal tax year (Part II),
 * a trust as a shareholder (Part III)
 * and an LLC electing late (Part IV)
 */
type SCorporationElection = {
  /** About the corporation */
  corporation: {
    /** What’s it called?
     *  @sample Sample Bakery, Inc. */
    name: string;
    address: Address;
    ein: EIN;
    /** When was it incorporated?
     *  @sample 12/01/2026 */
    incorporated: Date;
    /** Which state? */
    state: State;
    /** Has its name or address changed
     *  since it applied for the EIN? */
    changed: boolean;
  };
  /** When should the election start?
   *  @sample 01/01/2027 */
  effective: Date;
  /** Is it late? */
  late: false | {
    /** Why, and what did you do about
     *  it?
     *  @sample Our accountant missed it
     *  and we filed once we knew. */
    cause: LongText;
  };
  /** Who signs for the corporation? */
  officer: {
    name: FullName;
    /** What’s your title?
     *  @sample President */
    title: string;
    phone: Phone;
  };
  /** Any more shareholders?
   *  @min 1
   *  @max 100 */
  shareholders: Shareholder[];
};

type Shareholder = {
  name: PersonName;
  address: Address;
  number: PersonSSN;
  /** What percent do they own?
   *  @min 0
   *  @max 100
   *  @sample 100 */
  percent: number;
  /** When did they get it?
   *  @sample 12/01/2026 */
  acquired: Date;
};
