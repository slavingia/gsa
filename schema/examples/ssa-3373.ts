/**
 * Describe your day, for a disability claim
 * @form SSA-3373-BK
 * @omb 0960-0681
 * @notice Social Security warns that a false statement made to get benefits can be a federal crime. The form has no signature.
 */
type FunctionReport = {
  /** About you */
  you: {
    name: FullName;
    socialSecurityNumber: SocialSecurityNumber;
    address: MailingAddress;
    phone: Phone;
    email?: Email;
  };
  /** Home */
  home: {
    /** Where do you live? */
    place: 'House' | 'Apartment' | 'Boarding house' | 'Nursing home' | 'Shelter' | 'Group home' | 'Other';
    /** Who with? */
    company: 'Alone' | 'With family' | 'With friends' | 'Other';
  };
  /** How do your conditions limit your work? */
  limits: LongText;
  /** Each day */
  day: {
    /** What’s a day like, from waking up to going to bed? */
    typical: LongText;
    /** Do you take care of anyone else? */
    people: false | { /** Tell us more */ more: LongText; };
    /** Do you take care of pets or other animals? */
    animals: false | { /** Tell us more */ more: LongText; };
    /** Does anyone help with that? */
    helped: false | { /** Tell us more */ more: LongText; };
    /** What could you do before that you can’t do now? */
    before: LongText;
    /** Do the conditions affect sleep? */
    sleep: false | { /** Tell us more */ more: LongText; };
  };
  /** Personal care */
  care: {
    /** Is any of this a problem? */
    hard?: ('Dressing' | 'Bathing' | 'Hair care' | 'Shaving' | 'Eating' | 'Using the toilet' | 'Other')[];
    /** How so?
     *  @when has(hard) */
    how: LongText;
    /** Do you need reminders to take care of yourself? */
    reminders: false | { /** Tell us more */ more: LongText; };
    /** And help or reminders with medicine? */
    medicine: false | { /** Tell us more */ more: LongText; };
  };
  /** Meals */
  meals: {
    /** Do you make your own meals? */
    cooks: boolean;
    /** What kind, how often and how long does it take?
     *  @when cooks */
    which: LongText;
    /** Why not?
     *  @when !cooks */
    why: LongText;
  };
  /** House and yard work */
  chores: {
    /** Which chores can you do, how often and for how long? */
    which: LongText;
    /** Do you need help or encouragement? */
    help: false | { /** Tell us more */ more: LongText; };
  };
  /** Getting around */
  around: {
    /** How often do you go outside?
     *  @sample Twice a week */
    outside: string;
    /** How? */
    travel?: ('Walk' | 'Drive' | 'Ride in a car' | 'Bicycle' | 'Public transportation' | 'Other')[];
    /** Can you go out alone? */
    alone: boolean;
    /** Do you drive? */
    drives: boolean;
    /** Why not?
     *  @when !alone || !drives */
    why: LongText;
  };
  /** Shopping */
  shopping: {
    /** How do you shop? */
    ways?: ('In stores' | 'By phone' | 'By mail' | 'By computer')[];
    /** What for, how often and for how long?
     *  @when has(ways) */
    what: LongText;
  };
  /** Money */
  money: {
    /** Which of these can you do? */
    can?: ('Pay bills' | 'Count change' | 'Handle a savings account' | 'Use a checkbook or money orders')[];
    /** Has that changed since the conditions began? */
    changed: false | { /** Tell us more */ more: LongText; };
  };
  /** Free time */
  free: {
    /** What are your hobbies, and how often do you do them? */
    hobbies: LongText;
    /** What has changed? */
    changes: LongText;
    /** How do you spend time with others? */
    others?: ('In person' | 'Phone' | 'Email' | 'Texting' | 'Mail' | 'Video chat' | 'Other')[];
    /** Where do you go regularly?
     *  @sample The library */
    places: string;
    /** Do you need someone to go with you? */
    accompanied: boolean;
    /** Any problems getting along with others? */
    problems: false | { /** Tell us more */ more: LongText; };
  };
  /** Abilities */
  abilities: {
    /** What do the conditions affect? */
    affected: ('Lifting' | 'Squatting' | 'Bending' | 'Standing' | 'Reaching' | 'Walking' | 'Sitting' | 'Kneeling' | 'Talking' | 'Hearing' | 'Stair climbing' | 'Seeing' | 'Memory' | 'Completing tasks' | 'Concentration' | 'Understanding' | 'Following instructions' | 'Using hands' | 'Getting along with others')[];
    /** How so? */
    how: LongText;
    /** Which hand? */
    hand: 'Right' | 'Left';
    /** How far can you walk before you rest, and for how long?
     *  @sample Two blocks, then ten minutes */
    walk: string;
    /** How long can you pay attention?
     *  @sample Half an hour */
    attention: string;
    /** Do you finish what you start? */
    finishes: boolean;
    /** How well do written instructions go?
     *  @sample Well, if I can read them twice */
    written: string;
    /** And spoken ones?
     *  @sample Not well if there are many steps */
    spoken: string;
    /** How well with bosses, police or other authority?
     *  @sample Fine */
    authority: string;
    /** Have you lost a job over getting along with others? */
    fired: false | { /** Tell us more */ more: LongText; };
    /** How well with stress?
     *  @sample Not well */
    stress: string;
    /** And changes in routine?
     *  @sample It takes a few days */
    routine: string;
    /** Any unusual behavior or fears? */
    fears: false | { /** Tell us more */ more: LongText; };
  };
  /** Do you use any of these? */
  aids?: ('Crutches' | 'Cane' | 'Hearing aid' | 'Walker' | 'Brace or splint' | 'Glasses or contact lenses' | 'Wheelchair' | 'Artificial limb' | 'Artificial voice box' | 'Other')[];
  /** Who prescribed them, when, and when are they needed?
   *  @when has(aids) */
  aidsWhen: LongText;
  /** Does any medicine have side effects?
   *  @help Only for medicine taken now. */
  medicines: {
    /** Which medicine?
     *  @sample Sample medicine */
    name: string;
    /** What does it do?
     *  @sample Makes me sleepy */
    effect: string;
  }[];
  /** Anything else? */
  remarks?: LongText;
};
