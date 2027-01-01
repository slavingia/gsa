/**
 * Describe someone’s day, for their disability claim
 * @form SSA-3380-BK
 * @omb 0960-0635
 * @notice Social Security warns that a false statement made to get benefits can be a federal crime. The form has no signature.
 */
type FunctionReport = {
  /** Who is this about? */
  person: {
    /** What’s their name? */
    name: PersonName;
    /** What are they to you?
     *  @sample My brother */
    relationship: string;
    /** How long have you known them?
     *  @sample 20 years */
    known: string;
    /** How much time do you spend together, and what do you do? */
    together: LongText;
  };
  /** About you */
  you: {
    name: FullName;
    address: MailingAddress;
    phone: Phone;
    email?: Email;
  };
  /** Home */
  home: {
    /** Where do they live? */
    place: 'House' | 'Apartment' | 'Boarding house' | 'Nursing home' | 'Shelter' | 'Group home' | 'Other' | 'Don’t know';
    /** Who with? */
    company: 'Alone' | 'With family' | 'With friends' | 'Other' | 'Don’t know';
  };
  /** How do their conditions limit their work? */
  limits: LongText;
  /** Each day */
  day: {
    /** What’s a day like, from waking up to going to bed? */
    typical: LongText;
    /** Do they take care of anyone else? */
    people: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
    /** Do they take care of pets or other animals? */
    animals: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
    /** Does anyone help with that? */
    helped: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
    /** What could they do before that they can’t do now? */
    before: LongText;
    /** Do the conditions affect sleep? */
    sleep: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
  };
  /** Personal care */
  care: {
    /** Is any of this a problem? */
    hard?: ('Dressing' | 'Bathing' | 'Hair care' | 'Shaving' | 'Eating' | 'Using the toilet' | 'Other')[];
    /** How so?
     *  @when has(hard) */
    how: LongText;
    /** Do they need reminders to take care of themselves? */
    reminders: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
    /** And help or reminders with medicine? */
    medicine: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
  };
  /** Meals */
  meals: {
    /** Do they make their own meals? */
    cooks: 'Yes' | 'No' | 'Don’t know';
    /** What kind, how often and how long does it take?
     *  @when cooks === 'Yes' */
    which: LongText;
    /** Why not?
     *  @when cooks === 'No' */
    why: LongText;
  };
  /** House and yard work */
  chores: {
    /** Which chores do they do, how often and for how long? */
    which: LongText;
    /** Do they need help or encouragement? */
    help: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
  };
  /** Getting around */
  around: {
    /** How often do they go outside?
     *  @sample Twice a week */
    outside: string;
    /** How? */
    travel?: ('Walk' | 'Drive' | 'Ride in a car' | 'Bicycle' | 'Public transportation' | 'Other')[];
    /** Can they go out alone? */
    alone: 'Yes' | 'No' | 'Don’t know';
    /** Do they drive? */
    drives: 'Yes' | 'No' | 'Don’t know';
    /** Why not?
     *  @when alone === 'No' || drives === 'No' */
    why: LongText;
  };
  /** Shopping */
  shopping: {
    /** How do they shop? */
    ways?: ('In stores' | 'By phone' | 'By mail' | 'By computer')[];
    /** What for, how often and for how long?
     *  @when has(ways) */
    what: LongText;
  };
  /** Money */
  money: {
    /** Which of these can they do? */
    can?: ('Pay bills' | 'Count change' | 'Handle a savings account' | 'Use a checkbook or money orders')[];
    /** Has that changed since the conditions began? */
    changed: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
  };
  /** Free time */
  free: {
    /** What are their hobbies, and how often do they do them? */
    hobbies: LongText;
    /** What has changed? */
    changes: LongText;
    /** How do they spend time with others? */
    others?: ('In person' | 'Phone' | 'Email' | 'Texting' | 'Mail' | 'Video chat' | 'Other')[];
    /** Where do they go regularly?
     *  @sample The library */
    places: string;
    /** Do they need someone to go with them? */
    accompanied: 'Yes' | 'No' | 'Don’t know';
    /** Any problems getting along with others? */
    problems: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
  };
  /** Abilities */
  abilities: {
    /** What do the conditions affect? */
    affected: ('Lifting' | 'Squatting' | 'Bending' | 'Standing' | 'Reaching' | 'Walking' | 'Sitting' | 'Kneeling' | 'Talking' | 'Hearing' | 'Stair climbing' | 'Seeing' | 'Memory' | 'Completing tasks' | 'Concentration' | 'Understanding' | 'Following instructions' | 'Using hands' | 'Getting along with others' | 'Don’t know')[];
    /** How so? */
    how: LongText;
    /** Which hand? */
    hand: 'Right' | 'Left' | 'Don’t know';
    /** How far can they walk before they rest, and for how long?
     *  @sample Two blocks, then ten minutes */
    walk: string;
    /** How long can they pay attention?
     *  @sample Half an hour */
    attention: string;
    /** Do they finish what they start? */
    finishes: 'Yes' | 'No' | 'Don’t know';
    /** How well do written instructions go?
     *  @sample Well, if they can read them twice */
    written: string;
    /** And spoken ones?
     *  @sample Not well if there are many steps */
    spoken: string;
    /** How well with bosses, police or other authority?
     *  @sample Fine */
    authority: string;
    /** Have they lost a job over getting along with others? */
    fired: { answer: 'No' | 'Don’t know' } | { answer: 'Yes'; /** Tell us more */ more: LongText; };
    /** How well with stress?
     *  @sample Not well */
    stress: string;
    /** And changes in routine?
     *  @sample It takes a few days */
    routine: string;
    /** Any unusual behavior or fears? */
    fears: false | { /** Tell us more */ more: LongText; };
  };
  /** Do they use any of these? */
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
     *  @sample Makes them sleepy */
    effect: string;
  }[];
  /** Anything else? */
  remarks?: LongText;
};
