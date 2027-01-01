/**
 * Declare what you’re bringing in
 * @form CBP Form 6059B
 * @omb 1651-0009
 * @sign I have read the important information about this form and have made a truthful declaration.
 * @without the form’s table of duty-free amounts
 */
type CustomsDeclaration = {
  name: FullName;
  born: BirthDate;
  /** How many family members are with you?
   *  @min 0
   *  @sample 2 */
  family: number;
  /** Where will you stay in the United States? */
  address: Address;
  /** Which country issued your passport?
   *  @sample United States */
  passportFrom: string;
  /** What’s its number?
   *  @sample A00000000 */
  passportNumber: string;
  /** Which country do you live in?
   *  @sample United States */
  residence: string;
  /** Another country you visited on this trip?
   *  @each Country
   *  @sample Mexico */
  visited: string[];
  /** Which flight or ship?
   *  @sample XX 0000 */
  arrival: string;
  /** Is this trip mostly for business? */
  business: boolean;
  /** Are you bringing any of these? */
  bringing: {
    /** Fruits, vegetables, plants, seeds, food or insects? */
    plants: boolean;
    /** Meats, animals or animal products? */
    animals: boolean;
    /** Disease agents, cell cultures or snails? */
    agents: boolean;
    /** Soil, or have you been on a farm, ranch or pasture? */
    soil: boolean;
  };
  /** Have you been close to livestock? */
  livestock: boolean;
  /** Are you carrying more than $10,000 in money, or the same in other currency? */
  money: boolean;
  /** Do you have things to sell, or samples? */
  merchandise: boolean;
  /** Another thing to declare? */
  goods: { /** What is it? */ what: string; /** What’s it worth? */ value: Dollars }[];
  /** Total value
   *  @compute sum(goods.value) */
  total: Dollars;
};
