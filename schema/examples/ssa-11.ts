/**
 * Ask to manage someone’s benefits
 * @form SSA-11-BK
 * @finish in-person
 * @notice Social Security decides who can be a payee. It asks these questions in an interview, in person where it can.
 * @without an organization’s own questions, someone asking to be paid directly again, and the exact words to sign, because only the manual for this form could be read
 */
type PayeeRequest = {
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    address: MailingAddress;
    socialSecurityNumber: SocialSecurityNumber;
    phone: Phone;
    /** How long have you lived there?
     *  @sample 6 years */
    there: string;
  };
  /** Who gets the benefits? */
  person: {
    name: PersonName;
    number: PersonSSN;
    /** What are they to you?
     *  @sample My mother */
    relationship: string;
    /** How long have you known them?
     *  @sample All my life */
    known: string;
    /** Why can’t they manage the money themselves? */
    why: LongText;
  };
  /** Looking after them */
  care: {
    /** Why should it be you? */
    you: LongText;
    /** How will you know what they need? */
    contact: LongText;
    /** Do they have a legal guardian or conservator? */
    guardian: false | { /** Who? */ name: PersonName; phone: Phone };
    /** Who do they live with?
     *  @sample With me */
    lives: string;
    /** Are they a child whose parent lives somewhere else? */
    parent: false | { /** Which parent, and where? */ who: string };
    /** Is there someone else who could do this? */
    others: false | { /** Who? */ name: PersonName; phone: Phone };
  };
  /** About your own money and record */
  record: {
    /** Do they owe you money, or will they? */
    creditor: false | { /** How much, and for what? */ what: string };
    /** Where does your income come from?
     *  @sample My job at Sample Resort */
    income: string;
    /** Can Social Security check your criminal record? */
    check: boolean;
    /** Were you ever convicted of a felony? */
    convicted: false | { /** What, and when? */ what: LongText };
    /** Is there a felony warrant for your arrest? */
    warrant: boolean;
  };
};
