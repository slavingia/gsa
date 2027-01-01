/**
 * Tell Social Security you’re in school
 * @form SSA-1372-BK
 * @omb 0960-0105
 * @finish ink
 * @sign I declare under penalty of perjury that the information here is true and correct. I know that Social Security will use the earnings my employers report, and I let my school tell Social Security whether I am a student.
 * @without the page the school’s official fills in and signs
 */
type StudentStatement = {
  name: FullName;
  address: MailingAddress;
  socialSecurityNumber: SocialSecurityNumber;
  phone: Phone;
  /** Are you in school full time now? */
  attending: false | {
    /** What’s the school called?
     *  @sample Sample High School */
    school: string;
    /** What’s its address? */
    address: Address;
    /** When did the school year begin?
     *  @sample 08/2026 */
    began: Month;
    /** When will it end?
     *  @sample 06/2027 */
    ends: Month;
    program: Program;
    /** How many hours a week?
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
    /** When do you expect to graduate?
     *  @sample 06/2027 */
    graduate: Month;
    /** Which months before then won’t you be full time?
     *  @sample None */
    away: string;
  };
  /** Last school year */
  last: {
    /** Were you at the same school? */
    same: boolean;
    /** Which school, and where?
     *  @when !same
     *  @sample Sample Middle School, Ogden, UT */
    school: string;
    program: Program;
    /** How many hours a week?
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
  };
  /** Are you disabled? */
  disabled: boolean;
  /** Are you married? */
  married: false | { /** Since when? */ since: Date };
  /** Will you earn more than the limit this year?
   *  @help Social Security prints this year’s limit on the form it sends you. */
  earning: false | {
    /** How much in all?
     *  @sample 26000 */
    total: Dollars;
    /** Which month will you first go over?
     *  @sample 10/2027 */
    first: Month;
  };
  /** Does an employer pay you to go to school? */
  paid: boolean;
  /** Do you have a bank account? */
  bank: boolean;
  /** Is there a warrant for your arrest for fleeing prosecution, confinement or custody? */
  warrant: boolean;
};

type Program = 'High school' | 'Home school' | 'GED' | 'Technical or vocational' | 'Other';
