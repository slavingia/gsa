/**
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
