/**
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
