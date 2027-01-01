// Two forms as their agencies would publish them: one type each. The questions are the real forms', read on public
// pages (docs/hosted-forms/README.md lists them). Neither agency wrote these types or has agreed to any of this.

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
 * @without Social Security, VA
 * file and service numbers, phone,
 * email, and survivors’ benefits
 */
type IntentToFile = {
  veteranName: FullName;
  dateOfBirth: BirthDate;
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
