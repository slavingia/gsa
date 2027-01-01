/**
 * Renew a car’s registration
 * @form New York DMV Form MV-82
 * @sign I certify that the information I have given on this application is true and complete, and that the vehicle has
 * passed inspection and has current insurance.
 * @without commercial vehicles, trailers, an owner who isn’t the registrant, salvage and changes to the vehicle, and
 * the fee, which the page doesn’t state
 * @signer Co-registrant: shared.name when shared
 */
type RegistrationRenewal = {
  name: FullName;
  born: BirthDate;
  /** What’s your driver license number?
   *  @sample 000000000 */
  licenseNumber: string;
  /** What’s your sex? */
  sex: 'M' | 'F' | 'X';
  phone: Phone;
  mailingAddress: MailingAddress;
  /** Is this a new address? */
  newAddress: boolean;
  /** Is it registered to someone else too? */
  shared: false | {
    name: PersonName;
    born: Date;
    /** @sample 000000001 */
    licenseNumber: string;
  };
  /** The car */
  car: {
    /** What’s the plate number?
     *  @sample ABC1234 */
    plate: string;
    /** What’s the VIN?
     *  @min 17
     *  @max 17
     *  @sample 00000000000000000 */
    vin: string;
    year: Year;
    /** What make is it?
     *  @sample Honda */
    make: string;
    /** What does it run on? */
    power: 'Gas' | 'Diesel' | 'Electric' | 'Flex' | 'CNG' | 'Propane' | 'None' | 'Other';
    /** What color is it?
     *  @sample Blue */
    color: string;
    body: '2-door' | '4-door' | 'Pickup' | 'Van' | 'Convertible' | 'SUV' | 'Motorcycle' | 'Other';
  };
};
