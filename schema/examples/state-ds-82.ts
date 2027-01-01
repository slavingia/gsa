/**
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
