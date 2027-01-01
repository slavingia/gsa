/**
 * Apply for federal student aid
 * @form FAFSA 2027–28
 * @omb 1845-0001
 * @sign I certify that I will use federal and state student aid only for the cost of attending school, and that all of
 * the information I gave is true and complete to the best of my knowledge.
 * @signer Student’s spouse: spouse.name when family.marital === 'Married'
 * @signer Parent: parent.name when dependent
 * @without race and sex, grade level in detail, the special circumstances that change who counts as independent,
 * federal benefits received, a second parent who files their own taxes, and a preparer’s details
 */
type StudentAid = {
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
    email: Email;
    phone: Phone;
    /** What state do you live in? */
    state: State;
    /** Are you a citizen? */
    citizen: 'U.S. citizen or national' | 'Eligible noncitizen' | 'Neither';
  };
  /** School */
  school: {
    /** What year will you be in? */
    year: 'First' | 'Second' | 'Third or later' | 'Graduate';
    /** Another school to send this to?
     *  @each School
     *  @min 1
     *  @max 10
     *  @sample Weber State University */
    colleges: string[];
  };
  /** Your family */
  family: {
    /** Are you married? */
    marital: 'Single' | 'Married' | 'Separated' | 'Divorced' | 'Widowed';
    /** Do any of these fit you? */
    circumstances?: ('I’m a veteran or on active duty' | 'I have children I support' | 'I was in foster care or an orphan after 13' | 'I’m homeless or at risk of it')[];
    /** How many people are in your family?
     *  @min 1
     *  @sample 3 */
    size: number;
  };
  /** Needs a parent’s part
   *  @compute !(you.born < '2004-01-01' || family.marital === 'Married' || school.year === 'Graduate' || has(family.circumstances)) */
  dependent: boolean;
  /** I agree that the IRS can share my tax information */
  consent: true;
  money: Money;
  /** For your spouse
   *  @by Student’s spouse
   *  @when family.marital === 'Married' */
  spouse: Contributor;
  /** For a parent
   *  @by Parent
   *  @when dependent */
  parent: Contributor;
};

type Money = {
  /** In cash, savings and checking today?
   *  @sample 1200 */
  cash: Dollars;
  /** What are your investments worth, not counting your home?
   *  @sample 0 */
  investments: Dollars;
  /** What is your business or farm worth?
   *  @sample 0 */
  business: Dollars;
};

type Contributor = {
  name: PersonName;
  /** What’s your date of birth?
   *  @sample 05/20/1978 */
  born: Date;
  number: PersonSSN;
  email: Email;
  /** I agree that the IRS can share my tax information */
  consent: true;
  /** Your money */
  money: Money;
};
