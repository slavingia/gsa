/**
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
