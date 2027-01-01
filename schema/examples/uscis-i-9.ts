/**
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
