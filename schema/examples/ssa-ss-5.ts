/**
 * Get a Social Security card
 * @form SSA Form SS-5
 * @omb 0960-0066
 * @sign I declare under penalty of perjury that I have
 * examined all the information on this form, and it is
 * true and correct to the best of my knowledge.
 * @without the office’s own section
 * @es Get a Social Security card = Pida una tarjeta de Seguro Social
 * @es I declare under penalty of perjury that I have examined all the information on this form, and it is true and correct to the best of my knowledge. = Declaro bajo pena de perjurio que he examinado toda la información en este formulario y que es verdadera y correcta a mi mejor saber y entender.
 * @es About the person who needs the card = Sobre la persona que necesita la tarjeta
 * @es Who is the card for? = ¿Para quién es la tarjeta?
 * @es Me = Para mí
 * @es My child = Para mi hijo o hija
 * @es Someone I’m the guardian of = Para alguien bajo mi tutela
 * @es Where were you born? = ¿Dónde nació?
 * @es Are you a citizen? = ¿Es ciudadano?
 * @es U.S. citizen = Ciudadano de EE. UU.
 * @es Legal alien allowed to work = Extranjero legal con permiso para trabajar
 * @es Legal alien not allowed to work = Extranjero legal sin permiso para trabajar
 * @es Other = Otro
 * @es What’s your sex? = ¿Cuál es su sexo?
 * @es Male = Masculino
 * @es Female = Femenino
 * @es Have you had a card before? = ¿Ha tenido una tarjeta antes?
 * @es Yes = Sí
 * @es Don’t know = No sé
 */
type SocialSecurityCard = {
  /** Who is the card for? */
  applicant:
    | { who: 'Me' }
    | {
        who: 'My child' | 'Someone I’m the guardian of';
        /** What’s their name? */
        name: PersonName;
        /** When were they born?
         *  @sample 04/12/2024 */
        born: Date;
      };
  /** About the person who needs the card */
  about: {
    yourName: FullName;
    yourBirthDate: BirthDate;
    /** Where were you born?
     *  @sample Ogden, Utah */
    birthplace: string;
    /** Are you a citizen? */
    citizen: 'U.S. citizen' | 'Legal alien allowed to work' | 'Legal alien not allowed to work' | 'Other';
    /** What’s your sex? */
    sex: 'Male' | 'Female';
    /** Another name you’ve used? */
    otherName?: PersonName;
  };
  /** Your parents, when you were born */
  parents: {
    /** What was your mother’s name? */
    mother: PersonName;
    /** Her Social Security number, if you know it */
    motherSSN?: PersonSSN;
    /** What was your father’s name? */
    father: PersonName;
    /** His Social Security number, if you know it */
    fatherSSN?: PersonSSN;
  };
  /** Have you had a card before? */
  before:
    | {
        had: 'Yes';
        /** What name was on it? */
        nameOnCard: PersonName;
      }
    | { had: 'No' | 'Don’t know' };
  phone: Phone;
  address: MailingAddress;
};
