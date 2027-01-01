/**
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
