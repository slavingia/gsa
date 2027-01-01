// The forms people fill in most, and a few that someone starting a company needs, each as the type its agency could
// publish (Sahil, 2027-01-01: “Keep going expansively supporting 99.99% of forms by use”, “Add apply for EIN and 83b
// elections for example amongst others”). The questions are the real forms', read on public pages
// (docs/hosted-forms/coverage.md lists them), shortened, with what is left out under @without. No agency wrote these
// types or has agreed to any of this. Translations are ours and nobody has reviewed them.

/** Form SS-4, December 2026. Nobody types a responsible party's number: it goes with the verified identity. */
export const IRS_EIN = `/**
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
`;

/**
 * Form 15620, April 2025. Two products and a difference, and a deadline that waits for the next working day. A late
 * election has no effect, so the form stops instead of sending one.
 */
export const IRS_83B = `/**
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
`;

/** Form 2553. Every shareholder has to consent, so every name on the list signs. Read from the form's 2017 text. */
export const IRS_S_CORP = `/**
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
`;

/** Form W-9, March 2024. It goes to whoever is paying, never to the IRS. */
export const IRS_W9 = `/**
 * Give a payer your tax number
 * @form IRS Form W-9
 * @sign Under penalties of perjury, I
 * certify that the number on this form
 * is my correct taxpayer identification
 * number, that I am a U.S. citizen or
 * other U.S. person, that any FATCA
 * code I entered is correct, and that I
 * am not subject to backup withholding
 * unless I say so here.
 * @without the exemption codes and
 * account numbers
 */
type TaxpayerNumberRequest = {
  name: FullName;
  /** Is there a business name? */
  businessName?: string;
  /** How are you taxed? */
  taxed:
    | {
        as: 'Individual or sole proprietor';
        number: SocialSecurityNumber;
      }
    | {
        as:
          | 'C corporation'
          | 'S corporation'
          | 'Partnership'
          | 'Trust or estate'
          | 'LLC taxed as a C corporation'
          | 'LLC taxed as an S corporation'
          | 'LLC taxed as a partnership';
        ein: EIN;
      };
  address: MailingAddress;
  /** Has the IRS told you that you’re
   *  subject to backup withholding? */
  backupWithholding: boolean;
};
`;

/** Form 4868 for 2026, from the IRS's draft. */
export const IRS_EXTENSION = `/**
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
`;

/**
 * Form 1040 for 2026, for someone with wages, interest, children and the standard deduction. It is here to show that the
 * schema holds a tax return: brackets, the Tax Table's rounding, a credit that fades out and one that is paid back.
 * America doesn't file returns, so no screen offers it.
 */
export const IRS_1040 = `/**
 * File your federal tax return
 * @form IRS Form 1040
 * @omb 1545-0074
 * @sign Under penalties of perjury, I
 * declare that I have examined this return and, to the
 * best of my knowledge and belief, it is true, correct,
 * and complete.
 * @signer Spouse: filing.spouse when filing.status === 'Married filing jointly'
 * @due April 15, 2027
 * @table single 0 0.10, 12400 0.12, 50400 0.22, 105700 0.24, 201775 0.32, 256225 0.35, 640600 0.37
 * @table joint 0 0.10, 24800 0.12, 100800 0.22, 211400 0.24, 403550 0.32, 512450 0.35, 768700 0.37
 * @table head 0 0.10, 17700 0.12, 67450 0.22, 105700 0.24, 201750 0.32, 256200 0.35, 640600 0.37
 * @without married filing separately, every schedule,
 * the earned income credit, the deductions for tips, overtime and people over 65, capital gains, retirement income,
 * Social Security, blindness, self-employment, the extra taxes on pay and investments over $200,000 and the tests a dependent has to meet
 */
type IndividualTaxReturn = {
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
  };
  /** How are you filing? */
  filing:
    | { status: 'Single' | 'Head of household' }
    | {
        status: 'Married filing jointly';
        spouse: SpouseName;
        spouseSSN: PersonSSN;
        /** When was your spouse born?
         *  @sample 02/09/1989 */
        spouseBorn: Date;
      };
  /** Did you get, sell or trade digital assets in 2026? */
  digitalAssets: boolean;
  /** Anyone else you support? */
  dependents: {
    name: ChildName;
    born: ChildBirthDate;
    number: PersonSSN;
  }[];
  /** Another job in 2026?
   *  @min 1 */
  jobs: {
    /** Who did you work for?
     *  @sample Sample Resort */
    employer: string;
    ein: EIN;
    /** Wages, box 1
     *  @sample 74820 */
    wages: Dollars;
    /** Federal tax withheld, box 2
     *  @sample 6200 */
    withheld: Dollars;
  }[];
  /** Taxable interest
   *  @sample 140 */
  interest: Dollars;
  /** The sums */
  sums: {
    /** Wages
     *  @compute round(sum(jobs.wages)) */
    wages: Dollars;
    /** Total income, which here is the adjusted gross income
     *  @compute wages + round(interest) */
    income: Dollars;
    /** Standard deduction
     *  @compute filing.status === 'Married filing jointly' ? 32200 + (you.born < '1962-01-02' ? 1650 : 0) + (filing.spouseBorn < '1962-01-02' ? 1650 : 0) : (filing.status === 'Single' ? 16100 : 24150) + (you.born < '1962-01-02' ? 2050 : 0) */
    deduction: Dollars;
    /** Taxable income
     *  @compute max(0, income - deduction) */
    taxable: Dollars;
    /** What the Tax Table works from: the middle of its row
     *  @compute taxable >= 100000 ? taxable : taxable >= 3000 ? floor(taxable / 50) * 50 + 25 : taxable >= 25 ? floor(taxable / 25) * 25 + 12.5 : taxable >= 15 ? 20 : taxable >= 5 ? 10 : 0 */
    row: Dollars;
    /** Tax
     *  @compute round(filing.status === 'Married filing jointly' ? marginal(joint, row) : filing.status === 'Single' ? marginal(single, row) : marginal(head, row)) */
    tax: Dollars;
    /** Children under 17
     *  @compute countChildren */
    children: number;
    /** Child tax credit and credit for other dependents, before limits
     *  @compute max(0, children * 2200 + (count(dependents) - children) * 500 - 50 * ceil(max(0, income - (filing.status === 'Married filing jointly' ? 400000 : 200000)) / 1000)) */
    credit: Dollars;
    /** Credit used against the tax
     *  @compute min(tax, credit) */
    used: Dollars;
    /** Tax after credits
     *  @compute tax - used */
    total: Dollars;
    /** Tax withheld
     *  @compute round(sum(jobs.withheld)) */
    withheld: Dollars;
    /** Additional child tax credit
     *  @compute min(min(credit - used, children * 1700), round(0.15 * max(0, wages - 2500))) */
    additional: Dollars;
    /** Refund
     *  @compute max(0, withheld + additional - total) */
    refund: Dollars;
    /** Amount you owe
     *  @compute max(0, total - withheld - additional) */
    owed: Dollars;
  };
  /** Where should the IRS send a refund?
   *  @when sums.refund > 0 */
  refundTo?: BankAccount;
  /** Someone to call about this return? */
  designee: false | { name: PersonName; phone: Phone };
};
`.replace('@compute countChildren', '@compute sum(dependents.under17)').replace(`    number: PersonSSN;
  }[];`, `    number: PersonSSN;
    /** One for each child under 17 at the end of 2026
     *  @compute born > '2009-12-31' ? 1 : 0 */
    under17: number;
  }[];`);

/** Form W-4 for 2027. The employer fills in the last box, and keeps it: it never goes to the IRS. */
export const IRS_W4 = `/**
 * Tell your employer what to withhold
 * @form IRS Form W-4
 * @omb 1545-0074
 * @sign Under penalties of perjury, I
 * declare that this certificate, to the
 * best of my knowledge and belief, is
 * true, correct, and complete.
 * @signer Employer: employer.contact
 * @without the worksheets for two jobs
 * and for deductions
 */
type WithholdingCertificate = {
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    socialSecurityNumber: SocialSecurityNumber;
  };
  /** How do you file your taxes? */
  filing:
    | 'Single, or married filing separately'
    | 'Married filing jointly, or surviving spouse'
    | 'Head of household';
  /** Are you exempt from withholding? */
  exempt: boolean;
  /** Your household
   *  @when !exempt */
  household: {
    /** Do you and your spouse hold two
     *  jobs in all, with similar pay? */
    twoJobs: boolean;
    /** How many children under 17?
     *  @min 0
     *  @sample 2 */
    children: number;
    /** How many other dependents?
     *  @min 0
     *  @sample 0 */
    others: number;
    /** Claimed for dependents
     *  @compute children * 2300 + others * 500 */
    claimed: Dollars;
    /** Other income this year, not from
     *  a job?
     *  @sample 0 */
    otherIncome: Dollars;
    /** Deductions beyond the standard
     *  one?
     *  @sample 0 */
    deductions: Dollars;
    /** Anything extra to withhold from
     *  each paycheck?
     *  @sample 25 */
    extra: Dollars;
  };
  /** For the employer
   *  @by Employer */
  employer: {
    /** Who is filling this in? */
    contact: PersonName;
    /** What’s the company’s name?
     *  @sample Sample Resort */
    name: string;
    address: Address;
    /** What was the first day of work?
     *  @sample 01/04/2027 */
    firstDay: Date;
    ein: EIN;
  };
};
`;

/** Form I-9: an employee's part and an employer's part, by two people on two days. */
export const USCIS_I9 = `/**
 * Show you can work in the United States
 * @form USCIS Form I-9
 * @omb 1615-0047
 * @sign I am aware that federal law provides for
 * imprisonment and fines for false statements or the use
 * of false documents in completing this form. I attest,
 * under penalty of perjury, that this information,
 * including my citizenship or immigration status, is
 * true and correct.
 * @signer Preparer: preparer.name when helped
 * @signer Employer: employer.representative
 * @due You, by your first day of work. Your employer,
 * within three business days of it.
 * @without Supplement B, which an employer uses for a
 * rehire or when a work permit is renewed
 */
type EmploymentEligibility = {
  /** About you */
  employee: {
    name: FullName;
    /** Other last names you’ve used? */
    otherNames?: string;
    address: MailingAddress;
    born: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    email?: Email;
    phone?: Phone;
  };
  /** Which are you? */
  status:
    | { is: 'A citizen of the United States' }
    | { is: 'A noncitizen national of the United States' }
    | {
        is: 'A lawful permanent resident';
        /** What’s your USCIS number or A-number?
         *  @sample A000000000 */
        uscisNumber: string;
      }
    | {
        is: 'A noncitizen authorized to work';
        /** Until when? Leave it out if it has no end. */
        until?: Date;
        /** Which number do you have? */
        proof: 'USCIS number or A-number' | 'Form I-94 number' | 'Foreign passport number';
        /** What is it, with the country if it’s a passport?
         *  @sample 00000000000 */
        number: string;
      };
  /** Did someone help you fill this in, or translate it? */
  helped: boolean;
  /** For the person who helped
   *  @by Preparer
   *  @when helped */
  preparer: {
    name: PersonName;
    address: Address;
  };
  /** For the employer
   *  @by Employer */
  employer: {
    /** What’s the first day of work?
     *  @sample 01/04/2027 */
    firstDay: Date;
    /** Finish by
     *  @compute due(firstDay, 3) */
    lastDay: Date;
    /** Which documents did you see? */
    documents:
      | {
          seen: 'One from List A, for identity and work';
          listA: Seen;
        }
      | {
          seen: 'One from List B and one from List C';
          /** List B, for identity */
          listB: Seen;
          /** List C, for work */
          listC: Seen;
        };
    /** Did you examine them by an alternative procedure DHS allows? */
    alternative: boolean;
    /** Who examined them? */
    representative: PersonName;
    /** What’s their title?
     *  @sample Manager */
    title: string;
    /** What’s the business called?
     *  @sample Sample Resort */
    business: string;
    address: Address;
  };
};

type Seen = {
  /** What was it?
   *  @sample U.S. passport */
  title: string;
  /** Who issued it?
   *  @sample U.S. Department of State */
  issuer: string;
  /** What’s its number?
   *  @sample 000000000 */
  number: string;
  /** When does it expire, if it does?
   *  @sample 05/14/2034 */
  expires?: Date;
};
`;

/** Form SS-5, in English and Spanish. SSA publishes its own Spanish form, SS-5-SP. These Spanish words are ours. */
export const SSA_CARD = `/**
 * Get a Social Security card
 * @form SSA Form SS-5
 * @omb 0960-0066
 * @sign I declare under penalty of perjury that I have
 * examined all the information on this form, and it is
 * true and correct to the best of my knowledge.
 * @without the office’s own section
 * @es Get a Social Security card = Pida una tarjeta de Seguro Social
 * @es I declare under penalty of perjury that I have examined all the information on this form, and it is true and correct to the best of my knowledge. = Declaro bajo pena de perjurio que he examinado toda la información en este formulario y que es verdadera y correcta a mi mejor saber y entender.
 * @es About the person who needs the card = Sobre la persona que necesita la tarjeta
 * @es Who is the card for? = ¿Para quién es la tarjeta?
 * @es Me = Para mí
 * @es My child = Para mi hijo o hija
 * @es Someone I’m the guardian of = Para alguien bajo mi tutela
 * @es Where were you born? = ¿Dónde nació?
 * @es Are you a citizen? = ¿Es ciudadano?
 * @es U.S. citizen = Ciudadano de EE. UU.
 * @es Legal alien allowed to work = Extranjero legal con permiso para trabajar
 * @es Legal alien not allowed to work = Extranjero legal sin permiso para trabajar
 * @es Other = Otro
 * @es What’s your sex? = ¿Cuál es su sexo?
 * @es Male = Masculino
 * @es Female = Femenino
 * @es Have you had a card before? = ¿Ha tenido una tarjeta antes?
 * @es Yes = Sí
 * @es Don’t know = No sé
 */
type SocialSecurityCard = {
  /** Who is the card for? */
  applicant:
    | { who: 'Me' }
    | {
        who: 'My child' | 'Someone I’m the guardian of';
        /** What’s their name? */
        name: PersonName;
        /** When were they born?
         *  @sample 04/12/2024 */
        born: Date;
      };
  /** About the person who needs the card */
  about: {
    yourName: FullName;
    yourBirthDate: BirthDate;
    /** Where were you born?
     *  @sample Ogden, Utah */
    birthplace: string;
    /** Are you a citizen? */
    citizen: 'U.S. citizen' | 'Legal alien allowed to work' | 'Legal alien not allowed to work' | 'Other';
    /** What’s your sex? */
    sex: 'Male' | 'Female';
    /** Another name you’ve used? */
    otherName?: PersonName;
  };
  /** Your parents, when you were born */
  parents: {
    /** What was your mother’s name? */
    mother: PersonName;
    /** Her Social Security number, if you know it */
    motherSSN?: PersonSSN;
    /** What was your father’s name? */
    father: PersonName;
    /** His Social Security number, if you know it */
    fatherSSN?: PersonSSN;
  };
  /** Have you had a card before? */
  before:
    | {
        had: 'Yes';
        /** What name was on it? */
        nameOnCard: PersonName;
      }
    | { had: 'No' | 'Don’t know' };
  phone: Phone;
  address: MailingAddress;
};
`;

/** Form DS-82. The paper renewal is signed in ink and mailed with a photo and a fee. The State Department also renews online. */
export const STATE_PASSPORT = `/**
 * Renew your passport by mail
 * @form State Department Form DS-82
 * @sign I declare under penalty of perjury that I am a United States citizen or non-citizen national, that the
 * statements on this application are true and correct, and that the photograph is a genuine, current photograph of me.
 * @finish ink
 * @fee card === 'Passport card' ? 30 : card === 'Both' ? 160 : 130: U.S. Department of State
 * @without hair and eye color, occupation, employer, travel plans, an emergency contact and faster service
 */
type PassportRenewal = {
  /** Can you use this form? */
  eligible: {
    /** I can send in my last passport, and it’s undamaged */
    haveIt: true;
    /** I was at least 16 when it was issued */
    adult: true;
    /** It was issued less than 15 years ago */
    recent: true;
    /** It’s in my name, or I can prove the change */
    sameName: true;
  };
  /** What do you want? */
  card: 'Passport book' | 'Passport card' | 'Both';
  /** About you */
  you: {
    name: FullName;
    born: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    /** Where were you born?
     *  @sample Ogden, Utah */
    birthplace: string;
    /** What’s your sex? */
    sex: 'M' | 'F';
    address: MailingAddress;
    email: Email;
    phone: Phone;
  };
  /** Your last passport */
  last: {
    /** What’s its number?
     *  @sample A00000000 */
    number: string;
    /** When was it issued?
     *  @sample 03/15/2023 */
    issued: Date;
  };
  /** Has your name changed since? */
  newName: false | {
    /** How? */
    by: 'Marriage' | 'Court order';
    /** When?
     *  @sample 06/01/2024 */
    on: Date;
    /** Attach the certificate or order
     *  @record marriage */
    proof: Document;
  };
  /** A color photo from the last six months, 2 by 2 inches */
  photo: Photo;
};
`;

/** The national mail voter registration form. A state's own rules on the ID number and the party come with it. */
export const EAC_VOTER = `/**
 * Register to vote by mail
 * @form National Mail Voter Registration Form
 * @omb 3265-0015
 * @sign I have reviewed my state’s instructions and I swear or affirm that I am a United States citizen, I meet the
 * eligibility requirements of my state, and the information I have provided is true to the best of my knowledge under
 * penalty of perjury.
 * @finish ink
 * @due Your state sets the deadline, often 30 days before an election.
 * @without the map for a home with no street address, and each state’s own instructions
 */
type VoterRegistration = {
  /** Before you start */
  first: {
    /** I’m a citizen of the United States */
    citizen: true;
    /** I’ll be 18 or older by election day */
    oldEnough: true;
  };
  /** Which state are you registering in? */
  state: State;
  name: FullName;
  /** Where do you live? */
  home: Address;
  /** Where you get mail, if it’s different */
  mail?: Address;
  born: BirthDate;
  phone?: Phone;
  /** Your state’s ID number: a license number, or what your state asks for
   *  @sample 000000000 */
  idNumber: string;
  /** Which party, if your state asks?
   *  @sample None */
  party?: string;
  /** Race or ethnic group, if your state asks */
  race?: string;
  /** Has your name changed since you last registered? */
  oldName: false | { name: PersonName };
  /** Were you registered at another address? */
  oldAddress: false | { address: Address };
  /** Is someone helping you who can’t be you? */
  helper: false | { name: PersonName; address: Address; phone?: Phone };
};
`;

/** Part of the 2027–28 FAFSA, which up to four people fill in, each their own part. */
export const ED_FAFSA = `/**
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
`;

/**
 * Utah's Form 61APP, January 2027, the SNAP part of it: one application for SNAP, cash help, child care and medical
 * help. The people in the home repeat, each with a Social Security number if they have one. Utah publishes its own
 * Spanish form. The Spanish words here that are not its labels are ours.
 */
export const UTAH_SNAP = `/**
 * Apply for SNAP
 * @form DWS-ESD 61APP
 * @sign Under penalty of perjury, I
 * certify that the answers I have given
 * are complete and true, including the
 * citizenship or immigration status of
 * each person applying.
 * @without cash help, child care and
 * medical help, race, past benefits,
 * the work program’s questions, school
 * money, property and medical costs
 * @es Apply for SNAP = Solicite SNAP
 * @es Under penalty of perjury, I certify that the answers I have given are complete and true, including the citizenship or immigration status of each person applying. = Bajo pena de perjurio, certifico que las respuestas que he dado son completas y verdaderas, incluida la ciudadanía o el estado migratorio de cada persona que solicita.
 * @es cash help, child care and medical help, race, past benefits, the work program’s questions, school money, property and medical costs = ayuda en efectivo, cuidado de niños y ayuda médica, raza, beneficios anteriores, las preguntas del programa de trabajo, dinero para estudios, propiedades y gastos médicos
 * @es About you = Sobre usted
 * @es Your name = Nombre
 * @es Date of birth = Fecha de nacimiento
 * @es Social Security number = Número de Seguro Social
 * @es Mailing address = Dirección postal
 * @es What’s your phone number? = ¿Cuál es su número de teléfono?
 * @es Phone = Número de teléfono
 * @es Are you a U.S. citizen or an eligible noncitizen? = ¿Es ciudadano de EE. UU. o no ciudadano elegible?
 * @es Citizen = Ciudadano
 * @es Yes = Sí
 * @es Who lives with you = Quién vive con usted
 * @es Does anyone else live with you? = ¿Hay alguien más que vive con usted?
 * @es Household = Hogar
 * @es Person = Persona
 * @es What’s their name? = ¿Cómo se llama?
 * @es Name = Nombre
 * @es When were they born? = ¿Cuándo nació?
 * @es Born = Fecha de nacimiento
 * @es How are they related to you? = ¿Qué relación tiene con usted?
 * @es Relationship = Relación
 * @es Child = Hijo o hija
 * @es Husband or wife = Esposo o esposa
 * @es Parent = Padre o madre
 * @es Other relative = Otro familiar
 * @es Not related = Sin parentesco
 * @es Do you buy and prepare food with this person? = ¿Compra y prepara comida con esta persona?
 * @es Shares food = Comparte la comida
 * @es Are they applying too? = ¿También solicita?
 * @es Applying = Solicita
 * @es What’s their Social Security number, if they have one? = ¿Cuál es su número de Seguro Social, si tiene uno?
 * @es Number = Número
 * @es Money coming in = Ingresos
 * @es Does anyone have another job? = ¿Hay alguien en su hogar que tiene ingresos salariales?
 * @es Jobs = Trabajos
 * @es Job = Trabajo
 * @es Who has the job? = ¿Quién tiene el trabajo?
 * @es Who = Quién
 * @es Who do they work for? = ¿Cuál es el nombre del empleador?
 * @es Employer = Empleador
 * @es How much is it a month, before taxes? = ¿Cuánto es al mes, antes de impuestos?
 * @es Monthly pay = Pago mensual
 * @es Any other money each month, like Social Security, child support or unemployment? = ¿Otro dinero cada mes, como Seguro Social, manutención o desempleo?
 * @es Other income = Otros ingresos
 * @es Total each month = Total cada mes
 * @es Total = Total
 * @es Did anyone leave a job or work fewer hours in the last 30 days? = ¿Alguien dejó un trabajo o trabajó menos horas en los últimos 30 días?
 * @es Lost work = Perdió trabajo
 * @es What you have and what you pay = Lo que tiene y lo que paga
 * @es How much is in cash and in the bank? = ¿Cuánto tiene en efectivo y en el banco?
 * @es Savings = Ahorros
 * @es How much is rent or the mortgage each month? = ¿Cuánto paga de renta o hipoteca al mes?
 * @es Rent = Renta
 * @es Which do you pay yourself? = ¿Cuáles paga usted?
 * @es Utilities = Servicios públicos
 * @es Heating or cooling = Calefacción o aire acondicionado
 * @es Electricity, water, sewer or garbage = Electricidad, agua, alcantarillado o basura
 * @es Telephone = Teléfono
 * @es None, they’re included = Ninguno, están incluidos
 * @es Are you a migrant or seasonal farmworker? = ¿Es trabajador agrícola migrante o de temporada?
 * @es Farmworker = Trabajador agrícola
 * @es May get SNAP sooner = Puede recibir SNAP más pronto
 * @es Expedited = Más pronto
 * @es Would you like to register to vote too? = ¿También quiere registrarse para votar?
 * @es Register to vote = Registrarse para votar
 */
type SnapApplication = {
  /** About you */
  you: {
    yourName: FullName;
    dateOfBirth: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    mailingAddress: MailingAddress;
    /** What’s your phone number? */
    phone: Phone;
    /** Are you a U.S. citizen or an
     *  eligible noncitizen? */
    citizen: boolean;
  };

  /** Who lives with you */
  home: {
    /** Does anyone else live with you?
     *  @each Person */
    household: HouseholdMember[];
  };

  /** Money coming in */
  income: {
    /** Does anyone have another job? */
    jobs: Job[];
    /** Any other money each month, like
     *  Social Security, child support
     *  or unemployment?
     *  @sample 0 */
    otherIncome: Dollars;
    /** Total each month
     *  @compute sum(jobs.monthlyPay) + otherIncome */
    total: Dollars;
    /** Did anyone leave a job or work
     *  fewer hours in the last 30
     *  days? */
    lostWork: boolean;
  };

  /** What you have and what you pay */
  costs: {
    /** How much is in cash and in the
     *  bank?
     *  @sample 85 */
    savings: Dollars;
    /** How much is rent or the mortgage
     *  each month?
     *  @sample 1150 */
    rent: Dollars;
    /** Which do you pay yourself? */
    utilities: (
      | 'Heating or cooling'
      | 'Electricity, water, sewer or garbage'
      | 'Telephone'
      | 'None, they’re included'
    )[];
    /** Are you a migrant or seasonal
     *  farmworker? */
    farmworker: boolean;
    /** May get SNAP sooner
     *  @compute (income.total < 150 && savings <= 100) || income.total + savings < rent */
    expedited: boolean;
  };

  /** Would you like to register to vote
   *  too? */
  registerToVote: boolean;
};

type HouseholdMember = {
  /** What’s their name? */
  name: ChildName;
  /** When were they born? */
  born: ChildBirthDate;
  /** How are they related to you? */
  relationship:
    | 'Child'
    | 'Husband or wife'
    | 'Parent'
    | 'Other relative'
    | 'Not related';
  /** Do you buy and prepare food with
   *  this person? */
  sharesFood: boolean;
  /** Are they applying too? */
  applying: false | {
    /** What’s their Social Security
     *  number, if they have one? */
    number?: PersonSSN;
  };
};

type Job = {
  /** Who has the job? */
  who: PersonName;
  /** Who do they work for?
   *  @sample Sample Resort */
  employer: string;
  /** How much is it a month, before
   *  taxes?
   *  @sample 980 */
  monthlyPay: Dollars;
};
`;

/** CMS's short form for one adult, which also goes to Medicaid. */
export const CMS_HEALTH = `/**
 * Apply for health coverage
 * @form Application for Health Coverage and Help Paying Costs (Short Form)
 * @omb 0938-1191
 * @sign I’m signing this application under penalty of perjury, which means I’ve provided true answers to all of the
 * questions to the best of my knowledge. I know I may be subject to penalties under federal law if I intentionally
 * provide false information.
 * @without naturalization and immigration document details, race, more than one employer’s address, and the life-change
 * questions in Appendix D
 */
type HealthCoverage = {
  /** Is the short form for you? */
  first: {
    /** I’m not offered coverage by an employer, I have no dependents and nobody claims me as one */
    shortForm: true;
  };
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    /** Which county do you live in?
     *  @sample Weber */
    county: string;
    phone: Phone;
    email?: Email;
    /** Which language do you prefer?
     *  @sample English */
    language: string;
    born: BirthDate;
    /** What’s your sex? */
    sex: 'Female' | 'Male';
    socialSecurityNumber: SocialSecurityNumber;
    /** Are you a U.S. citizen or national? */
    citizen: boolean;
    /** Do you have eligible immigration status?
     *  @when !citizen */
    eligibleStatus: boolean;
    /** Are you pregnant? */
    pregnant: false | {
      /** How many babies are expected?
       *  @min 1
       *  @sample 1 */
      babies: number;
    };
    /** Do you have a condition that limits what you can do, or live in a medical facility? */
    limits: boolean;
  };
  /** Another job?
   *  @max 10 */
  jobs: {
    /** Who do you work for?
     *  @sample Sample Resort */
    employer: string;
    /** What do you earn, before taxes?
     *  @sample 1400 */
    wages: Dollars;
    /** How often? */
    every: Often;
    /** How many hours a week?
     *  @min 0
     *  @max 168
     *  @sample 30 */
    hours: number;
  }[];
  /** Any other income this month? */
  other: { kind: 'Unemployment' | 'Pension' | 'Social Security' | 'Retirement accounts' | 'Alimony' | 'Farming or fishing' | 'Rent or royalties' | 'Self-employment' | 'Other'; /** How much? */ amount: Dollars; /** How often? */ every: Often }[];
  /** In the past year, did you do any of these? */
  changed: 'Changed jobs' | 'Stopped working' | 'Worked fewer hours' | 'None of these';
  /** Are you enrolled in coverage now? */
  covered: false | { /** Which? */ by: 'Medicaid' | 'CHIP' | 'Medicare' | 'TRICARE' | 'VA health care' | 'Peace Corps' | 'Other' };
  /** Did your state find you not eligible for Medicaid or CHIP in the past 90 days? */
  denied: false | { /** When? */ on: Date };
  /** How many years can the Marketplace use tax data to renew your help? */
  renewFor: '5 years' | '4 years' | '3 years' | '2 years' | '1 year' | 'Don’t use it';
};

type Often = 'Hourly' | 'Weekly' | 'Every 2 weeks' | 'Twice a month' | 'Monthly' | 'Yearly';
`;

/** VA Form 10-10CG, May 2024. The veteran and the caregiver each fill in and sign their own part. */
export const VA_CAREGIVER = `/**
 * Apply for caregiver support
 * @form VA Form 10-10CG
 * @omb 2900-0768
 * @sign I certify that the people named
 * in this application are involved in
 * my care, and that the information
 * provided in this form is correct and
 * true to the best of my knowledge and
 * belief.
 * @signer Caregiver: caregiver.name
 * @without a representative who signs
 * for someone, a second caregiver, the
 * caregiver’s other address and phone,
 * and sex at birth
 */
type CaregiverApplication = {
  /** About you */
  veteran: {
    veteranName: FullName;
    dateOfBirth: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
    /** Which county?
     *  @sample Weber */
    county: string;
    phone: Phone;
    email?: Email;
    /** Which VA medical center or clinic
     *  do you use?
     *  @sample Ogden clinic */
    clinic: string;
  };

  /** For your caregiver
   *  @by Caregiver */
  caregiver: {
    /** What’s your name? */
    name: PersonName;
    /** What’s your date of birth?
     *  @sample 02/09/1989 */
    born: Date;
    /** What’s your Social Security
     *  number? */
    number?: PersonSSN;
    /** What’s your address? */
    address: Address;
    phone: Phone;
    /** What are you to the veteran? */
    relationship:
      | 'Spouse'
      | 'Parent'
      | 'Son'
      | 'Daughter'
      | 'Grandchild'
      | 'Other';
    /** I’m at least 18 */
    adult: true;
    /** I’m family, or I live with the
     *  veteran full time, or will */
    close: true;
    /** I agree to give personal care
     *  services to the veteran */
    willing: true;
    /** I understand this doesn’t make
     *  me a VA employee */
    notEmployed: true;
  };
};
`;

/** CBP Form 6059B, one for each family. */
export const CBP_DECLARATION = `/**
 * Declare what you’re bringing in
 * @form CBP Form 6059B
 * @omb 1651-0009
 * @sign I have read the important information about this form and have made a truthful declaration.
 * @without the form’s table of duty-free amounts
 */
type CustomsDeclaration = {
  name: FullName;
  born: BirthDate;
  /** How many family members are with you?
   *  @min 0
   *  @sample 2 */
  family: number;
  /** Where will you stay in the United States? */
  address: Address;
  /** Which country issued your passport?
   *  @sample United States */
  passportFrom: string;
  /** What’s its number?
   *  @sample A00000000 */
  passportNumber: string;
  /** Which country do you live in?
   *  @sample United States */
  residence: string;
  /** Another country you visited on this trip?
   *  @each Country
   *  @sample Mexico */
  visited: string[];
  /** Which flight or ship?
   *  @sample XX 0000 */
  arrival: string;
  /** Is this trip mostly for business? */
  business: boolean;
  /** Are you bringing any of these? */
  bringing: {
    /** Fruits, vegetables, plants, seeds, food or insects? */
    plants: boolean;
    /** Meats, animals or animal products? */
    animals: boolean;
    /** Disease agents, cell cultures or snails? */
    agents: boolean;
    /** Soil, or have you been on a farm, ranch or pasture? */
    soil: boolean;
  };
  /** Have you been close to livestock? */
  livestock: boolean;
  /** Are you carrying more than $10,000 in money, or the same in other currency? */
  money: boolean;
  /** Do you have things to sell, or samples? */
  merchandise: boolean;
  /** Another thing to declare? */
  goods: { /** What is it? */ what: string; /** What’s it worth? */ value: Dollars }[];
  /** Total value
   *  @compute sum(goods.value) */
  total: Dollars;
};
`;

/** New York's MV-82, February 2026, for renewing a car used only for personal driving. Other states ask less. */
export const NY_REGISTRATION = `/**
 * Renew a car’s registration
 * @form New York DMV Form MV-82
 * @sign I certify that the information I have given on this application is true and complete, and that the vehicle has
 * passed inspection and has current insurance.
 * @without commercial vehicles, trailers, an owner who isn’t the registrant, salvage and changes to the vehicle, and
 * the fee, which the page doesn’t state
 * @signer Co-registrant: shared.name when shared
 */
type RegistrationRenewal = {
  name: FullName;
  born: BirthDate;
  /** What’s your driver license number?
   *  @sample 000000000 */
  licenseNumber: string;
  /** What’s your sex? */
  sex: 'M' | 'F' | 'X';
  phone: Phone;
  mailingAddress: MailingAddress;
  /** Is this a new address? */
  newAddress: boolean;
  /** Is it registered to someone else too? */
  shared: false | {
    name: PersonName;
    born: Date;
    /** @sample 000000001 */
    licenseNumber: string;
  };
  /** The car */
  car: {
    /** What’s the plate number?
     *  @sample ABC1234 */
    plate: string;
    /** What’s the VIN?
     *  @min 17
     *  @max 17
     *  @sample 00000000000000000 */
    vin: string;
    year: Year;
    /** What make is it?
     *  @sample Honda */
    make: string;
    /** What does it run on? */
    power: 'Gas' | 'Diesel' | 'Electric' | 'Flex' | 'CNG' | 'Propane' | 'None' | 'Other';
    /** What color is it?
     *  @sample Blue */
    color: string;
    body: '2-door' | '4-door' | 'Pickup' | 'Van' | 'Convertible' | 'SUV' | 'Motorcycle' | 'Other';
  };
};
`;

/** Colorado's DR 2746, June 2025: a license renewed by mail, with the fee worked out. */
export const CO_LICENSE = `/**
 * Renew a driver’s license
 * @form Colorado Form DR 2746
 * @sign I certify, under penalty of perjury, that the above information is true and correct.
 * @fee 32 + (motorcycle ? 2 : 0) + (has(donation) ? donation : 0): Colorado Department of Revenue
 * @rule !suspended: You can’t renew by mail while your driving privilege is suspended, revoked or denied.
 * @finish ink
 * @without the voter registration pages and the card for people without lawful presence
 */
type LicenseRenewal = {
  name: FullName;
  born: BirthDate;
  /** What’s your license number?
   *  @sample 00-000-0000 */
  licenseNumber: string;
  /** How tall are you?
   *  @sample 5 ft 8 in */
  height: string;
  /** What do you weigh, in pounds?
   *  @min 1
   *  @sample 160 */
  weight: number;
  /** What color is your hair? */
  hair: 'Black' | 'Brown' | 'Blond' | 'Red' | 'Gray' | 'White' | 'Bald';
  /** What color are your eyes? */
  eyes: 'Brown' | 'Blue' | 'Green' | 'Hazel' | 'Gray' | 'Black';
  address: MailingAddress;
  /** Keep a motorcycle endorsement? */
  motorcycle: boolean;
  /** Is your driving privilege suspended, revoked or denied anywhere? */
  suspended: boolean;
  /** Do you have a license from another state? */
  elsewhere: false | { /** Which? */ state: State };
  /** In the past two years, have you had a condition that could make driving unsafe? */
  condition: boolean;
  /** I had an eye exam in the last year and see 20/40 or better in my better eye */
  vision: true;
  /** Do you want to be listed as an organ donor? */
  donor: boolean;
  /** Would you like to give to the donation fund?
   *  @sample 1 */
  donation?: Dollars;
};
`;

/** North Carolina's NCUI 500, the one paper initial claim that was read in full. Most states take it online or by phone. */
export const NC_CLAIM = `/**
 * File for unemployment
 * @form North Carolina Form NCUI 500
 * @sign I register for work and claim unemployment benefits. I certify, under penalty of perjury, that my answers are
 * correct, that I am unemployed, and that I will accept suitable work. I authorize my former employers to release
 * information about my claim.
 * @without the interviewer’s own section, and the work history a state asks for online
 */
type InitialClaim = {
  name: FullName;
  socialSecurityNumber: SocialSecurityNumber;
  address: MailingAddress;
  phone: Phone;
  /** Are you a U.S. citizen? */
  citizen: false | true;
  /** What’s your work permit number?
   *  @when !citizen
   *  @sample 000000000 */
  permit: string;
  /** Your last job */
  last: {
    /** Who did you work for?
     *  @sample Sample Resort */
    employer: string;
    address: Address;
    /** When did you start?
     *  @sample 04/02/2023 */
    from: Date;
    /** When did you stop?
     *  @sample 12/18/2026 */
    to: Date;
    /** Why did it end? */
    reason: 'Laid off, no work' | 'Quit' | 'Fired' | 'Hours cut' | 'Other';
  };
  /** In the past two years, did you work for the federal government as a civilian? */
  federal: boolean;
  /** In the past two years, did you work in another state? */
  otherState: boolean;
  /** Have you applied for or do you get a disability payment? */
  disability: boolean;
  /** Have you turned down work since you lost your job? */
  refused: boolean;
  /** Have you filed for unemployment under another law? */
  elsewhere: false | { /** Where? */ where: State };
  /** Did you get, or will you get, separation pay? */
  separationPay: false | { /** How much? */ amount: Dollars; from: Date; to: Date };
  /** Have you applied for or do you get a pension? */
  pension: false | { /** From when? */ from: Date };
};
`;
