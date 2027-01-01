// Five forms as their agencies would publish them: one text each. The questions are the real forms', read on public
// pages (docs/hosted-forms/types.md lists them). No agency wrote these types or has agreed to any of this.

/** VA Form 21-0966, May 2026, for a veteran filing for themself. The form's other parts are listed under @without. */
export const VA_INTENT = `/**
 * Intent to File a Claim
 * @form VA Form 21-0966
 * @omb 2900-0826
 * @sign By filing this form, I
 * hereby indicate my intent to
 * apply for one or more general
 * benefits under the laws
 * administered by VA. I understand
 * that this is not a claim for
 * benefits, that I must file a
 * complete application for each
 * benefit, and that VA must
 * receive it within one year.
 * @without VA file and service
 * numbers, phone,
 * email, and survivors’ benefits
 */
type IntentToFile = {
  veteranName: FullName;
  dateOfBirth: BirthDate;
  socialSecurityNumber: SocialSecurityNumber;
  mailingAddress: MailingAddress;

  /** Have you ever filed a
   *  VA claim? */
  filedBefore: boolean;

  /** Which benefits do you
   *  intend to file for? */
  benefits: (
    | 'Compensation'
    | 'Pension'
  )[];

  /** Do you agree to get
   *  electronic mail from VA
   *  about your claim? */
  electronicMail: boolean;
};
`;

/**
 * VA Form 10-10EZ, February 2025, which is six pages on paper. Branches, people who repeat, dates, money and a document
 * are all here. What it leaves out is under @without, and the wording of a few questions is shortened.
 */
export const VA_HEALTH = `/**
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
`;

/**
 * Form 14039, February 2026. Who it is for decides what else it asks, two levels down for someone acting for another
 * person. At least one of its three reasons has to be a yes, which is a rule and not a type.
 */
export const IRS_IDENTITY_THEFT = `/**
 * Identity theft affidavit
 * @form IRS Form 14039
 * @omb 1545-2139
 * @sign Under penalty of perjury, I
 * declare that, to the best of my
 * knowledge and belief, the
 * information entered on this form
 * is true, correct, complete, and
 * made in good faith.
 * @rule impact.returnFiled || impact.claimedAsDependent || impact.usedForWork:
 * Say yes to at least one thing that
 * happened. If none did, this isn’t
 * the right form.
 * @without the taxpayer number of
 * anyone but you, the CAF number
 * and a second phone number
 */
type IdentityTheftAffidavit = {
  /** Who are you filing for? */
  situation:
    | { who: 'Myself' }
    | {
        who: 'Myself, about an IRS letter';
        /** What’s the notice or letter
         *  number?
         *  @sample CP01E */
        notice: string;
      }
    | {
        who: 'My dependent child or relative';
        /** What’s their name? */
        victim: PersonName;
        /** What are you to them? */
        relationship:
          | 'Parent or legal guardian'
          | 'Fiduciary'
          | 'Power of attorney'
          | 'Other';
      }
    | {
        who: 'Someone else, living or deceased';
        /** What’s their name? */
        victim: PersonName;
        /** Why are you filing for
         *  them? */
        standing:
          | { reason: 'I’m the surviving spouse' }
          | {
              reason: 'The court appointed me to represent the estate';
              /** Attach the court
               *  certificate */
              certificate: Document;
            }
          | {
              reason: 'They died and nobody was appointed';
              /** Attach the death
               *  certificate or notice */
              notice: Document;
              /** What are you to them? */
              relationship:
                | 'Child'
                | 'Parent or legal guardian'
                | 'Other';
            }
          | {
              reason: 'I’m their conservator or hold a Form 2848';
              /** Attach the paper that
               *  says so */
              authority: Document;
            };
      };

  /** What happened */
  impact: {
    /** Did someone use the
     *  information to file a federal
     *  tax return? */
    returnFiled: false | {
      /** Is a spouse also a victim? */
      spouseToo: boolean;
    };
    /** Was someone wrongly claimed as
     *  a dependent? */
    claimedAsDependent: boolean;
    /** Was the Social Security number
     *  or ITIN used to get a job? */
    usedForWork: boolean;
    /** What happened, and how did it
     *  affect the tax account?
     *  @sample My e-filed return was
     *  rejected because one was
     *  already filed. */
    explanation: LongText;
    /** When did you become aware of
     *  it?
     *  @sample 02/09/2026 */
    aware: Date;
  };

  /** How to reach you */
  contact: {
    yourName: FullName;
    taxpayerNumber: SocialSecurityNumber;
    mailingAddress: MailingAddress;
    /** Was the address on the last
     *  return different? */
    oldAddress: false | {
      /** What was it? */
      address: Address;
    };
    phone: Phone;
    /** When is the best time to call?
     *  @sample Weekday mornings */
    bestTime: string;
    /** Which language do you
     *  prefer? */
    language: 'English' | 'Spanish' | 'Other';
  };

  /** The tax account */
  account: {
    /** What about the last tax
     *  return? */
    lastReturn:
      | {
          filed: 'One was filed';
          /** What name was on it?
           *  @sample Jordan Rivera */
          name: PersonName;
          /** What year was it for?
           *  @sample 2024 */
          year: Year;
        }
      | { filed: 'None was required, or it showed no income' };
    /** Which tax years were
     *  affected? Say Unknown if you
     *  don’t know.
     *  @sample 2025 */
    affected: string;
  };
};
`;

/**
 * Form 9465, December 2026, which types alone can't hold: lines 7 and 9 are sums, a blank line 10 means line 9 over 72
 * months, and on a joint return both people sign. The bank account for direct debit is optional and left out.
 */
export const IRS_PAYMENT_PLAN = `/**
 * Ask for a payment plan
 * @form IRS Form 9465
 * @omb 1545-0074
 * @sign I authorize the IRS to contact
 * third parties and to disclose my tax
 * information to them to process this
 * request and run the plan. If the
 * plan is approved, I agree to its
 * terms.
 * @signer Spouse: joint.spouse when joint
 * @without the bank account for direct
 * debit, the low-income checkbox, the
 * closed business’s number, a work
 * phone and a foreign address
 */
type PaymentPlanRequest = {
  /** Which tax form is this for?
   *  @sample 1040 */
  taxForm: string;
  /** Which tax years?
   *  @each Tax year
   *  @min 1
   *  @max 10 */
  years: Year[];

  /** About you */
  you: {
    yourName: FullName;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
    /** Is that address new since your
     *  last return? */
    newAddress: boolean;
    homePhone: Phone;
    /** Did you own a business that has
     *  closed? */
    closedBusiness: false | {
      /** What was it called?
       *  @sample Sample Bakery */
      name: string;
    };
  };

  /** Is this for a joint return? */
  joint: false | {
    spouse: SpouseName;
  };

  /** What you owe
   *  @rule payment <= total: The payment
   *  can’t be more than you owe. */
  owed: {
    /** How much do you owe on your
     *  return or notice?
     *  @sample 8400 */
    onReturn: Dollars;
    /** Any other balances due?
     *  @help Count any in a plan you
     *  already have.
     *  @sample 1200 */
    otherBalances: Dollars;
    /** Total you owe
     *  @compute onReturn + otherBalances */
    total: Dollars;
    /** How much are you paying with
     *  this request?
     *  @sample 600 */
    payment: Dollars;
    /** Left to pay
     *  @compute total - payment */
    balance: Dollars;
  };

  /** Your plan
   *  @rule !has(monthly) || monthly <= owed.balance:
   *  The monthly payment can’t be more
   *  than what’s left to pay. */
  plan: {
    /** How much can you pay each month?
     *  @help Leave it out and the IRS
     *  divides what’s left by 72 months.
     *  @sample 250 */
    monthly?: Dollars;
    /** Monthly payment
     *  @compute has(monthly) ? monthly : owed.balance / 72 */
    planned: Dollars;
    /** Which day of the month?
     *  @help The 28th at the latest.
     *  @min 1
     *  @max 28
     *  @sample 15 */
    day: number;
  };
};
`;

/** Utah's weekly claim, with the same questions form.ts has (types.test.ts holds the two together). */
export const UTAH_WEEKLY = `/**
 * Weekly unemployment claim
 * @without the employer, dates of
 * work and exact pay
 */
type WeeklyClaim = {
  name: FullName;

  /** Did you work or attend
   *  paid training? */
  worked: false | {
    /** How much did you earn,
     *  before taxes? */
    pay: Dollars;
  };

  /** Were you able and available
   *  for full-time work? */
  ableToWork: boolean;

  /** Did you turn down
   *  any work? */
  refusedWork: boolean;

  /** How many new employers
   *  did you contact? */
  newEmployers:
    | 'Four or more'
    | 'Fewer than four';
};
`;
