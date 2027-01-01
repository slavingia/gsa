/**
 * Apply for an EIN
 * @form IRS Form SS-4
 * @omb 1545-0003
 * @sign Under penalties of perjury, I
 * declare that I have examined this
 * application, and to the best of my
 * knowledge and belief, it is true,
 * correct, and complete.
 * @due The IRS gives one EIN a day to
 * each responsible party.
 * @without the rarer kinds of entity,
 * a minor as the owner, and a third
 * party designee, who needs your
 * signature in ink
 */
type EmployerIdentificationNumber = {
  /** About the business */
  business: {
    /** What’s its legal name?
     *  @sample Sample Bakery LLC */
    legalName: string;
    /** Does it trade under another
     *  name?
     *  @sample Ogden Loaves */
    tradeName?: string;
    mailingAddress: MailingAddress;
    /** Is the business somewhere
     *  else? */
    elsewhere: false | {
      /** What’s the street address? */
      street: Address;
    };
    /** Which county is it in?
     *  @sample Weber */
    county: string;
    /** Which state? */
    state: State;
  };

  /** Who owns or controls it */
  responsible: {
    name: FullName;
    socialSecurityNumber: SocialSecurityNumber;
    /** What’s your title?
     *  @sample Managing member */
    title: string;
    phone: Phone;
  };

  /** What kind of business is it? */
  entity:
    | { kind: 'Sole proprietor' }
    | {
        kind: 'LLC';
        /** How many members does it
         *  have?
         *  @min 1
         *  @sample 1 */
        members: number;
        /** Was it organized in the
         *  United States? */
        organizedHere: boolean;
      }
    | {
        kind: 'Partnership';
        /** Which state was it
         *  formed in? */
        formedIn: State;
      }
    | {
        kind: 'Corporation';
        /** Which tax form will it
         *  file? */
        files: '1120' | '1120-S' | 'Another';
        /** Which state was it
         *  incorporated in? */
        incorporatedIn: State;
      }
    | {
        kind: 'Nonprofit';
        /** What kind?
         *  @sample Food bank */
        purpose: string;
      }
    | {
        kind: 'Trust';
        /** What’s the grantor’s Social
         *  Security number? */
        grantorSSN: PersonSSN;
      }
    | {
        kind: 'Estate';
        /** What was the Social Security
         *  number of the person who
         *  died? */
        decedentSSN: PersonSSN;
      };

  /** Why do you need an EIN? */
  reason:
    | {
        why: 'Started a new business';
        /** What type?
         *  @sample Bakery */
        type: string;
      }
    | { why: 'Hired employees' }
    | {
        why: 'For a bank';
        /** What for?
         *  @sample Checking account */
        purpose: string;
      }
    | {
        why: 'Changed the type of organization';
        /** To what?
         *  @sample Corporation */
        to: string;
      }
    | { why: 'Bought a business' }
    | { why: 'To follow the IRS’s withholding rules' }
    | {
        why: 'Created a trust or pension plan';
        /** What type?
         *  @sample Living trust */
        plan: string;
      };

  /** When did it start, or when did
   *  you buy it?
   *  @sample 12/15/2026 */
  started: Date;
  /** Which month does its accounting
   *  year end in? */
  yearEnds: MonthName;

  /** Will it have employees in the
   *  next 12 months? */
  employees: false | {
    /** Farm workers, at most?
     *  @min 0
     *  @sample 0 */
    agricultural: number;
    /** Household workers, at most?
     *  @min 0
     *  @sample 0 */
    household: number;
    /** Everyone else, at most?
     *  @min 0
     *  @sample 3 */
    other: number;
    /** When will it first pay wages?
     *  @sample 02/01/2027 */
    firstPaid: Date;
    /** Will its employment tax surely
     *  be $1,000 or less for the year?
     *  @help If so it can file Form 944
     *  once a year. */
    small: boolean;
  };

  /** What does it mostly do? */
  activity:
    | 'Construction'
    | 'Real estate'
    | 'Rental and leasing'
    | 'Manufacturing'
    | 'Transportation and warehousing'
    | 'Finance and insurance'
    | 'Health care and social assistance'
    | 'Accommodation and food service'
    | 'Wholesale, agent or broker'
    | 'Wholesale, other'
    | 'Retail'
    | 'Other';
  /** What does it sell or make?
   *  @sample Bread and pastries */
  products: string;

  /** Has it had an EIN before? */
  before: false | {
    /** What was it? */
    previous: EIN;
  };
};

type MonthName =
  | 'January'
  | 'February'
  | 'March'
  | 'April'
  | 'May'
  | 'June'
  | 'July'
  | 'August'
  | 'September'
  | 'October'
  | 'November'
  | 'December';
