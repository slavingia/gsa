/**
 * Report a change
 * @form DWS-ESD 475
 * @due For SNAP, the 10th of the month after the change. For medical, child care and financial help, within 10 days of it.
 * @rule !(has(help.yours) && has(help.theirs)) || help.yours + help.theirs > 0: Say what each of you pays.
 */
type ChangeReport = {
  name: FullName;
  socialSecurityNumber: SocialSecurityNumber;
  /** What’s your case number?
   *  @sample SAMPLE-0001 */
  caseNumber: string;
  /** What changed?
   *  @sample I started a job at Sample Resort on December 7. */
  change: LongText;
  /** Will it last past this month? */
  lasting: boolean;
  /** Did you move? */
  moved: false | {
    /** What’s the new address? */
    to: Address;
    /** What do you pay for rent or a mortgage each month?
     *  @sample 1100 */
    rent: Dollars;
    /** Which utilities do you pay for? */
    utilities?: ('Heating' | 'Cooling' | 'Phone' | 'Electric' | 'Water, sewer or garbage')[];
  };
  /** Does someone help you pay these?
   *  @when moved */
  help: false | {
    /** Who? */
    who: PersonName;
    /** What do you pay?
     *  @sample 700 */
    yours: Dollars;
    /** What do they pay?
     *  @sample 400 */
    theirs: Dollars;
  };
  /** Do you want to stop any help? */
  stop: false | {
    /** Which? */
    which: ('Financial' | 'Medicaid' | 'SNAP' | 'Child care')[];
    /** Why?
     *  @sample I earn enough now. */
    why: string;
  };
};
