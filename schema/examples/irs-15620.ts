/**
 * Make an 83(b) election
 * @form IRS Form 15620
 * @omb 1545-0074
 * @sign Under penalties of perjury, I
 * declare that the information here
 * is true, correct, and complete to
 * the best of my knowledge and belief.
 * I will give a copy to the person I
 * performed the services for.
 * @due The IRS has to have it within 30
 * days of the transfer. If day 30 is a
 * weekend or a legal holiday, the next
 * working day counts.
 * @rule today <= property.deadline:
 * The 30 days are over, so the IRS
 * can’t take this election. Talk to a
 * tax adviser.
 * @rule property.transferred <= today:
 * The election can’t be made before
 * the property is yours.
 * @without a transfer to someone else,
 * a tax year that isn’t the calendar’s,
 * and property with no count, like a
 * share of profits in percent
 */
type Section83bElection = {
  /** About you */
  you: {
    name: FullName;
    taxpayerNumber: SocialSecurityNumber;
    address: MailingAddress;
  };

  /** What you received */
  property: {
    /** What is it?
     *  @sample Common stock of Sample
     *  Bakery, Inc. */
    description: LongText;
    /** When was it transferred to you?
     *  @sample 17 days ago */
    transferred: Date;
    /** File by
     *  @compute due(transferred, 30) */
    deadline: Date;
    /** Tax year
     *  @compute year(transferred) */
    taxYear: Year;
    /** What restrictions are on it?
     *  @sample It vests over four years
     *  and is forfeited if I leave. */
    restrictions: LongText;
  };

  /** What it was worth */
  value: {
    /** How many shares or units?
     *  @min 0.0001
     *  @sample 4000000 */
    quantity: number;
    /** What was each one worth?
     *  @help Ignore the restrictions.
     *  @min 0
     *  @sample 0.0001 */
    each: number;
    /** Fair market value
     *  @compute quantity * each */
    worth: Dollars;
    /** What did you pay for each?
     *  @min 0
     *  @sample 0.0001 */
    price: number;
    /** What you paid
     *  @compute quantity * price */
    paid: Dollars;
    /** Counted as income this year
     *  @compute worth - paid */
    income: Dollars;
  };

  /** Who did you do the work for? */
  company: {
    /** What’s the company called?
     *  @sample Sample Bakery, Inc. */
    name: string;
    ein?: EIN;
    address?: Address;
  };
};
