/**
 * Get more time to file your taxes
 * @form IRS Form 4868
 * @omb 1545-0074
 * @due April 15, 2027. This gives you
 * more time to file, not to pay.
 * @notice The IRS says you don’t sign
 * this form.
 * @rule paying <= balance:
 * You can’t pay more than is due.
 * @without the boxes for Form 1040-NR
 * and for a declared disaster
 */
type ExtensionRequest = {
  name: FullName;
  address: MailingAddress;
  socialSecurityNumber: SocialSecurityNumber;
  /** Are you filing with your spouse? */
  joint: false | {
    spouse: SpouseName;
    /** What’s your spouse’s Social
     *  Security number? */
    spouseSSN: PersonSSN;
  };
  /** What do you think your total tax
   *  for 2026 is?
   *  @sample 6200 */
  estimate: Dollars;
  /** What have you already paid?
   *  @help Count what was withheld from
   *  your pay.
   *  @sample 5400 */
  paid: Dollars;
  /** Balance due
   *  @compute max(0, estimate - paid) */
  balance: Dollars;
  /** How much are you paying now?
   *  @help The IRS takes it. America
   *  doesn’t.
   *  @sample 0 */
  paying: Dollars;
  /** Will you be out of the country on
   *  April 15? */
  abroad: boolean;
};
