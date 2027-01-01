/**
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
