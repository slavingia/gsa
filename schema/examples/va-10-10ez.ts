/**
 * Apply for VA health care
 * @form VA Form 10-10EZ
 * @omb 2900-0091
 * @sign I agree to pay the VA copays
 * that apply to me, and to VA
 * contacting me at the phone and
 * email I gave. I assign to VA the
 * right to collect from my health
 * plan for care that isn’t for a
 * service-connected condition.
 * @without Medicare and service
 * numbers, sex, race,
 * religion, birthplace, language,
 * next of kin, a separate home
 * address, and each exposure site
 */
type HealthApplication = {
  /** About you */
  you: {
    veteranName: FullName;
    dateOfBirth: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    mailingAddress: MailingAddress;
    mobilePhone?: Phone;
    email?: Email;
    /** Who should we call in an
     *  emergency? */
    emergencyContact: PersonName;
    /** What’s their phone number? */
    emergencyPhone: Phone;
    /** Which VA medical center or
     *  clinic do you prefer?
     *  @sample Ogden clinic */
    preferredClinic: string;
    /** Should VA call you to set up
     *  your first appointment? */
    callMe: boolean;
  };

  /** Your service */
  service: {
    lastBranch: ServiceBranch;
    discharge: DischargeType;
    /** When did you last enter
     *  service?
     *  @sample 06/12/2010 */
    lastEntry: Date;
    /** When were you last
     *  discharged?
     *  @sample 08/31/2014 */
    lastDischarge: Date;
    /** Were you awarded a Purple
     *  Heart? */
    purpleHeart: boolean;
    /** Are you a former prisoner of
     *  war? */
    prisonerOfWar: boolean;
    /** Did you serve in a combat
     *  theater after November 11,
     *  1998? */
    combat: boolean;
    /** Do you have a VA
     *  service-connected rating? */
    rated: boolean;
    /** Were you exposed to any
     *  toxins or hazards? */
    exposed: false | {
      /** Which ones? */
      hazards: Hazard[];
      from: Month;
      to: Month;
    };
  };

  /** Your insurance */
  insurance: {
    /** Do you have health insurance,
     *  including through a spouse? */
    insured: false | {
      /** What’s the insurer’s name?
       *  @sample Sample Mutual */
      insurer: string;
      /** Who holds the policy? */
      policyHolder: PersonName;
      /** What’s the policy number?
       *  @sample SAMPLE-123 */
      policyNumber: string;
    };
    /** Are you eligible for
     *  Medicaid? */
    medicaid: boolean;
    /** Are you enrolled in Medicare
     *  Part A? */
    medicarePartA: false | {
      /** When did it start? */
      since: Date;
    };
  };

  /** What’s your marital status? */
  marital:
    | {
        status: 'Married';
        spouse: SpouseName;
        marriedOn: MarriageDate;
        /** What’s your spouse’s date
         *  of birth?
         *  @sample 02/09/1989 */
        spouseBorn: Date;
      }
    | {
        status:
          | 'Never married'
          | 'Separated'
          | 'Widowed'
          | 'Divorced';
      };

  /** Do you have another child to
   *  list? */
  children: Child[];

  /** Are you working? */
  work:
    | {
        status: 'Full time' | 'Part time';
        /** Who do you work for?
         *  @sample Sample Resort */
        company: string;
      }
    | {
        status: 'Retired';
        /** When did you retire? */
        retiredOn: Date;
      }
    | { status: 'Not employed' };

  /** Will you share your household’s
   *  finances for last year? */
  finances: false | {
    /** What did you earn from work,
     *  before taxes?
     *  @sample 41000 */
    wages: Dollars;
    /** What did you net from a farm,
     *  ranch, property or business?
     *  @sample 0 */
    business: Dollars;
    /** What other income did you
     *  have?
     *  @sample 0 */
    otherIncome: Dollars;
    /** What did you pay for medical
     *  care that nobody paid back?
     *  @sample 850 */
    medical: Dollars;
    /** What did you pay for your own
     *  college or training?
     *  @sample 0 */
    education: Dollars;
  };

  /** Attach your DD 214 or other
   *  discharge papers
   *  @record archives */
  dischargePapers: Document;
};

type Child = {
  name: ChildName;
  born: ChildBirthDate;
  /** How are they related to you? */
  relationship:
    | 'Son'
    | 'Daughter'
    | 'Stepson'
    | 'Stepdaughter';
  /** Were they permanently and
   *  totally disabled before 18? */
  disabled: boolean;
};

type Hazard =
  | 'Air pollutants'
  | 'Asbestos'
  | 'Chemicals'
  | 'Contaminated water at Camp Lejeune'
  | 'Mustard gas'
  | 'Radiation'
  | 'SHAD'
  | 'Warfare agents'
  | 'Another hazard';
