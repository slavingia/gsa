/**
 * Apply for SNAP
 * @form DWS-ESD 61APP
 * @sign Under penalty of perjury, I
 * certify that the answers I have given
 * are complete and true, including the
 * citizenship or immigration status of
 * each person applying.
 * @without cash help, child care and
 * medical help, race, past benefits,
 * the work program’s questions, school
 * money, property and medical costs
 * @es Apply for SNAP = Solicite SNAP
 * @es Under penalty of perjury, I certify that the answers I have given are complete and true, including the citizenship or immigration status of each person applying. = Bajo pena de perjurio, certifico que las respuestas que he dado son completas y verdaderas, incluida la ciudadanía o el estado migratorio de cada persona que solicita.
 * @es cash help, child care and medical help, race, past benefits, the work program’s questions, school money, property and medical costs = ayuda en efectivo, cuidado de niños y ayuda médica, raza, beneficios anteriores, las preguntas del programa de trabajo, dinero para estudios, propiedades y gastos médicos
 * @es About you = Sobre usted
 * @es Your name = Nombre
 * @es Date of birth = Fecha de nacimiento
 * @es Social Security number = Número de Seguro Social
 * @es Mailing address = Dirección postal
 * @es What’s your phone number? = ¿Cuál es su número de teléfono?
 * @es Phone = Número de teléfono
 * @es Are you a U.S. citizen or an eligible noncitizen? = ¿Es ciudadano de EE. UU. o no ciudadano elegible?
 * @es Citizen = Ciudadano
 * @es Yes = Sí
 * @es Who lives with you = Quién vive con usted
 * @es Does anyone else live with you? = ¿Hay alguien más que vive con usted?
 * @es Household = Hogar
 * @es Person = Persona
 * @es What’s their name? = ¿Cómo se llama?
 * @es Name = Nombre
 * @es When were they born? = ¿Cuándo nació?
 * @es Born = Fecha de nacimiento
 * @es How are they related to you? = ¿Qué relación tiene con usted?
 * @es Relationship = Relación
 * @es Child = Hijo o hija
 * @es Husband or wife = Esposo o esposa
 * @es Parent = Padre o madre
 * @es Other relative = Otro familiar
 * @es Not related = Sin parentesco
 * @es Do you buy and prepare food with this person? = ¿Compra y prepara comida con esta persona?
 * @es Shares food = Comparte la comida
 * @es Are they applying too? = ¿También solicita?
 * @es Applying = Solicita
 * @es What’s their Social Security number, if they have one? = ¿Cuál es su número de Seguro Social, si tiene uno?
 * @es Number = Número
 * @es Money coming in = Ingresos
 * @es Does anyone have another job? = ¿Hay alguien en su hogar que tiene ingresos salariales?
 * @es Jobs = Trabajos
 * @es Job = Trabajo
 * @es Who has the job? = ¿Quién tiene el trabajo?
 * @es Who = Quién
 * @es Who do they work for? = ¿Cuál es el nombre del empleador?
 * @es Employer = Empleador
 * @es How much is it a month, before taxes? = ¿Cuánto es al mes, antes de impuestos?
 * @es Monthly pay = Pago mensual
 * @es Any other money each month, like Social Security, child support or unemployment? = ¿Otro dinero cada mes, como Seguro Social, manutención o desempleo?
 * @es Other income = Otros ingresos
 * @es Total each month = Total cada mes
 * @es Total = Total
 * @es Did anyone leave a job or work fewer hours in the last 30 days? = ¿Alguien dejó un trabajo o trabajó menos horas en los últimos 30 días?
 * @es Lost work = Perdió trabajo
 * @es What you have and what you pay = Lo que tiene y lo que paga
 * @es How much is in cash and in the bank? = ¿Cuánto tiene en efectivo y en el banco?
 * @es Savings = Ahorros
 * @es How much is rent or the mortgage each month? = ¿Cuánto paga de renta o hipoteca al mes?
 * @es Rent = Renta
 * @es Which do you pay yourself? = ¿Cuáles paga usted?
 * @es Utilities = Servicios públicos
 * @es Heating or cooling = Calefacción o aire acondicionado
 * @es Electricity, water, sewer or garbage = Electricidad, agua, alcantarillado o basura
 * @es Telephone = Teléfono
 * @es None, they’re included = Ninguno, están incluidos
 * @es Are you a migrant or seasonal farmworker? = ¿Es trabajador agrícola migrante o de temporada?
 * @es Farmworker = Trabajador agrícola
 * @es May get SNAP sooner = Puede recibir SNAP más pronto
 * @es Expedited = Más pronto
 * @es Would you like to register to vote too? = ¿También quiere registrarse para votar?
 * @es Register to vote = Registrarse para votar
 */
type SnapApplication = {
  /** About you */
  you: {
    yourName: FullName;
    dateOfBirth: BirthDate;
    socialSecurityNumber: SocialSecurityNumber;
    mailingAddress: MailingAddress;
    /** What’s your phone number? */
    phone: Phone;
    /** Are you a U.S. citizen or an
     *  eligible noncitizen? */
    citizen: boolean;
  };

  /** Who lives with you */
  home: {
    /** Does anyone else live with you?
     *  @each Person */
    household: HouseholdMember[];
  };

  /** Money coming in */
  income: {
    /** Does anyone have another job? */
    jobs: Job[];
    /** Any other money each month, like
     *  Social Security, child support
     *  or unemployment?
     *  @sample 0 */
    otherIncome: Dollars;
    /** Total each month
     *  @compute sum(jobs.monthlyPay) + otherIncome */
    total: Dollars;
    /** Did anyone leave a job or work
     *  fewer hours in the last 30
     *  days? */
    lostWork: boolean;
  };

  /** What you have and what you pay */
  costs: {
    /** How much is in cash and in the
     *  bank?
     *  @sample 85 */
    savings: Dollars;
    /** How much is rent or the mortgage
     *  each month?
     *  @sample 1150 */
    rent: Dollars;
    /** Which do you pay yourself? */
    utilities: (
      | 'Heating or cooling'
      | 'Electricity, water, sewer or garbage'
      | 'Telephone'
      | 'None, they’re included'
    )[];
    /** Are you a migrant or seasonal
     *  farmworker? */
    farmworker: boolean;
    /** May get SNAP sooner
     *  @compute (income.total < 150 && savings <= 100) || income.total + savings < rent */
    expedited: boolean;
  };

  /** Would you like to register to vote
   *  too? */
  registerToVote: boolean;
};

type HouseholdMember = {
  /** What’s their name? */
  name: ChildName;
  /** When were they born? */
  born: ChildBirthDate;
  /** How are they related to you? */
  relationship:
    | 'Child'
    | 'Husband or wife'
    | 'Parent'
    | 'Other relative'
    | 'Not related';
  /** Do you buy and prepare food with
   *  this person? */
  sharesFood: boolean;
  /** Are they applying too? */
  applying: false | {
    /** What’s their Social Security
     *  number, if they have one? */
    number?: PersonSSN;
  };
};

type Job = {
  /** Who has the job? */
  who: PersonName;
  /** Who do they work for?
   *  @sample Sample Resort */
  employer: string;
  /** How much is it a month, before
   *  taxes?
   *  @sample 980 */
  monthlyPay: Dollars;
};
