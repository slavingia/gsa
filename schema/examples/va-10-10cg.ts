/**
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
