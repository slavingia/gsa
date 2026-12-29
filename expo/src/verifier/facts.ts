export type AgencyId = 'login' | 'irs' | 'va' | 'ssa' | 'dod' | 'utah';

export const AGENCIES: Record<AgencyId, { name: string; full: string; title: string; holds: string; term: string; issued: string; expires: string; route?: string }> = {
  login: { name: 'Login with America', full: 'Login with America', title: 'Age and identity', holds: 'Your age, and that you’re a verified person', term: 'While you stay verified', issued: 'Dec 2, 2026', expires: 'Dec 2, 2027' },
  irs: { name: 'IRS', full: 'Internal Revenue Service', title: 'Proof of income', holds: 'Income, household size and filing', route: 'Here the IRS signs each fact. In another draft the IRS app seals the figure and Login with America attests to the seal.', term: 'Until next year’s return', issued: 'Dec 13, 2026', expires: 'Apr 15, 2027' },
  va: { name: 'VA', full: 'Department of Veterans Affairs', title: 'Veteran status', holds: 'Service, discharge, disability rating', term: 'One year', issued: 'Dec 13, 2026', expires: 'Dec 13, 2027' },
  ssa: { name: 'SSA', full: 'Social Security Administration', title: 'Social Security benefits', holds: 'SSI, SSDI, retirement, monthly amount', term: 'Three months', issued: 'Dec 13, 2026', expires: 'Mar 13, 2027' },
  dod: { name: 'DoD', full: 'Department of Defense', title: 'Military service', holds: 'Active duty, Reserve, dependent, retired', term: 'One month', issued: 'Dec 13, 2026', expires: 'Jan 13, 2027' },
  utah: { name: 'Utah', full: 'State of Utah', title: 'State-Endorsed Digital Identity', holds: 'That Utah endorsed your identity', term: 'Until the endorsement ends', issued: 'Dec 2, 2026', expires: 'Dec 2, 2027' },
};

export const agencyOrder: AgencyId[] = ['irs', 'ssa', 'va', 'dod', 'login'];
/** The agencies whose facts one person can ask another for. Utah's credential is only shown from the wallet, so it is not among them. The order is part of the wire format. */
export const pickerOrder: AgencyId[] = ['login', 'irs', 'va', 'ssa', 'dod'];

export type Line = { limit: number; under: boolean };

type Common = {
  id: string;
  code: number;
  agency: AgencyId;
  attribute: string;
  field: string;
  name: string;
  checks: string;
};

export type StatusFact = Common & { shape: 'status'; asks: string; reads: string; label: string; no: string };
export type ThresholdFact = Common & { shape: 'threshold'; bits: 8 | 16 | 24; lines: Line[]; /** A real program’s own limits. A listed check asks them; the picker does not offer them. */ programs?: Line[]; unit: 'age' | 'dollars' | 'people' | 'percent' | 'monthly' };
export type ValueFact = Common & { shape: 'value'; bits: 8; asks: string; reads: string; label: string };
export type Fact = StatusFact | ThresholdFact | ValueFact;

const atLeast = (...limits: number[]): Line[] => limits.map((limit) => ({ limit, under: false }));
const under = (...limits: number[]): Line[] => limits.map((limit) => ({ limit, under: true }));

function status(code: number, agency: AgencyId, id: string, name: string, asks: string, reads: string, label: string, no: string, field: string, checks: string): StatusFact {
  return { shape: 'status', code, agency, id, attribute: id, name, asks, reads, label, no, field, checks };
}

/** Utah’s 2025 household income limit for a low-income property tax abatement. The rule says “less than”. */
export const RELIEF = 44221;
/** The Marshall White Center’s for a family of four: income “must not exceed” $46,771, so the line is the next whole dollar. */
export const SCHOLARSHIP = 46772;

export const FACTS: Fact[] = [
  { shape: 'threshold', code: 1, agency: 'login', id: 'age', attribute: 'age', name: 'Age', bits: 8, unit: 'age',
    lines: [...atLeast(18, 21, 62, 65), ...under(55)], field: 'age in years on 2026-12-13',
    checks: 'Retailers, venues, senior discounts, online age gates' },
  status(2, 'login', 'person', 'A verified person', 'Are they a verified person?', 'Are you a verified person?', 'Verified person', 'you aren’t verified',
    'identity verified by Login with America', 'Ticketing and anti-fraud checks that need one real person'),
  { shape: 'threshold', code: 3, agency: 'irs', id: 'agi', attribute: 'agi', name: '2025 adjusted gross income', bits: 24, unit: 'dollars',
    lines: under(40000, 60000, 80000), programs: under(RELIEF, SCHOLARSHIP), field: '2025 adjusted gross income on one return in whole dollars',
    checks: 'SNAP, Medicaid, Lifeline, housing, fee waivers, student aid' },
  status(4, 'irs', 'filed', 'Filed a 2025 return', 'Did they file a 2025 tax return?', 'Did you file a 2025 tax return?', 'Filed a 2025 return', 'you didn’t file a 2025 return',
    '2025 return filed', 'Lenders, immigration sponsors, aid offices'),
  { shape: 'threshold', code: 5, agency: 'irs', id: 'household', attribute: 'household', name: 'Household size', bits: 8, unit: 'people',
    lines: atLeast(2, 4), field: 'people on the 2025 return', checks: 'Any program whose limit depends on household size' },
  { shape: 'value', code: 6, agency: 'irs', id: 'household-size', attribute: 'household', name: 'Household size, shown', bits: 8,
    asks: 'How many people are on their 2025 return?', reads: 'How many people are on your 2025 return?', label: 'People on the 2025 return',
    field: 'people on the 2025 return', checks: 'Any program whose limit depends on household size' },
  status(7, 'irs', 'no-balance', 'No balance due', 'Do they owe the IRS nothing?', 'Do you owe the IRS nothing?', 'No balance due', 'you owe the IRS a balance',
    'no balance due', 'Licensing boards, contractors, passport holds'),

  status(8, 'va', 'veteran', 'Veteran', 'Are they a veteran?', 'Are you a veteran?', 'Veteran', 'you aren’t a veteran',
    'veteran', 'State ID designations, employers, retailers, state benefits'),
  status(9, 'va', 'honorable', 'Honorable discharge', 'Was their discharge honorable?', 'Was your discharge honorable?', 'Honorable discharge', 'your discharge wasn’t honorable',
    'honorable discharge', 'Hiring preference, state benefits'),
  { shape: 'threshold', code: 10, agency: 'va', id: 'rating', attribute: 'rating', name: 'Disability rating', bits: 8, unit: 'percent',
    lines: atLeast(10, 30, 50, 70, 100), field: 'combined service-connected rating in percent',
    checks: 'Property tax exemptions, hiring preference, fee waivers, parks pass' },
  status(11, 'va', 'post-911', 'Served after 9/11', 'Did they serve after September 11, 2001?', 'Did you serve after September 11, 2001?', 'Served after 9/11', 'you didn’t serve after September 11, 2001',
    'service on or after 2001-09-11', 'Some state and county benefits'),
  status(12, 'va', 'va-health', 'VA health care', 'Are they enrolled in VA health care?', 'Are you enrolled in VA health care?', 'Enrolled in VA health care', 'you aren’t enrolled in VA health care',
    'enrolled in VA health care', 'Other health coverage, pharmacies'),
  status(13, 'va', 'survivor', 'Survivor or dependent', 'Are they a veteran’s survivor or dependent?', 'Are you a veteran’s survivor or dependent?', 'Survivor or dependent of a veteran', 'you aren’t a veteran’s survivor or dependent',
    'survivor or dependent of a veteran', 'Education and tax benefits'),

  status(14, 'ssa', 'ssi', 'Receives SSI', 'Do they receive SSI?', 'Do you receive SSI?', 'Receives SSI', 'you don’t receive SSI',
    'receives Supplemental Security Income', 'Lifeline, utility discounts, Medicaid in most states'),
  status(15, 'ssa', 'ssdi', 'Receives SSDI', 'Do they receive SSDI?', 'Do you receive SSDI?', 'Receives SSDI', 'you don’t receive SSDI',
    'receives Social Security Disability Insurance', 'Reduced transit fares, parks Access Pass, loan discharge'),
  status(16, 'ssa', 'retirement', 'Receives retirement benefits', 'Do they receive retirement benefits?', 'Do you receive retirement benefits?', 'Receives retirement benefits', 'you don’t receive retirement benefits',
    'receives retirement benefits', 'Senior programs'),
  { shape: 'threshold', code: 17, agency: 'ssa', id: 'benefit', attribute: 'benefit', name: 'Monthly benefit', bits: 16, unit: 'monthly',
    lines: under(1000, 2000, 3000), field: 'monthly benefit in whole dollars', checks: 'Housing, energy assistance' },
  status(18, 'ssa', 'ssn-match', 'Name matches their number', 'Does their name match their Social Security number?', 'Does your name match your Social Security number?', 'Name matches Social Security number', 'your name doesn’t match your number',
    'name matches Social Security number', 'Employers, banks'),
  status(19, 'ssa', 'payee', 'Representative payee', 'Are they someone’s representative payee?', 'Are you someone’s representative payee?', 'Representative payee', 'you aren’t a representative payee',
    'representative payee for someone', 'Banks, benefit offices'),

  status(20, 'dod', 'active', 'On active duty', 'Are they on active duty?', 'Are you on active duty?', 'On active duty', 'you aren’t on active duty',
    'on active duty', 'Lenders and landlords for the legal protections, retailers'),
  status(21, 'dod', 'dependent', 'Military dependent', 'Are they a military dependent?', 'Are you a military dependent?', 'Military dependent', 'you aren’t a military dependent',
    'military dependent', 'Schools, health coverage, discounts'),
  status(22, 'dod', 'reserve', 'Reserve or Guard', 'Are they in the Reserve or Guard?', 'Are you in the Reserve or Guard?', 'Reserve or Guard', 'you aren’t in the Reserve or Guard',
    'Reserve or National Guard member', 'Employers'),
  status(23, 'dod', 'retired', 'Retired from service', 'Are they retired from military service?', 'Are you retired from military service?', 'Retired from service', 'you aren’t retired from service',
    'retired from military service', 'Base access, discounts'),

  status(24, 'utah', 'state-id', 'State-Endorsed Digital Identity', 'Did Utah endorse their identity?', 'Did Utah endorse your identity?', 'State-Endorsed Digital Identity', 'Utah hasn’t endorsed your identity',
    'identity endorsed by the State of Utah', 'State agencies, counties, anyone who needs one real person'),
];

export type FactId = string;
const byId = new Map(FACTS.map((f) => [f.id, f]));
const byCode = new Map(FACTS.map((f) => [f.code, f]));

export function fact(id: FactId) {
  const found = byId.get(id);
  if (!found) throw new Error('Unknown fact');
  return found;
}

export const factByCode = (code: number) => byCode.get(code);

export type Freshness = { window?: number; until?: true; why: string };

const FRESH: Record<string, Freshness> = {
  'login.age': { window: 31, why: 'Age in whole years changes on a birthday' },
  'login.person': { until: true, why: 'Verification lapses on a set date' },
  'utah.state-id': { why: 'Stands until the state revokes it, which is not checked here' },
  'irs.agi': { why: 'A filed figure for a closed year' },
  'irs.filed': { why: 'A filed return stays filed' },
  'irs.household': { why: 'A filed figure for a closed year' },
  'irs.no-balance': { window: 30, why: 'A balance can appear any month' },
  'va.veteran': { why: 'Past service does not change' },
  'va.honorable': { why: 'A discharge is rarely changed' },
  'va.rating': { window: 90, why: 'Ratings are re-evaluated' },
  'va.post-911': { why: 'Past service does not change' },
  'va.va-health': { window: 90, why: 'Enrollment can end' },
  'va.survivor': { window: 90, why: 'Survivor benefits can end' },
  'ssa.ssi': { window: 35, why: 'Paid monthly and can stop' },
  'ssa.ssdi': { window: 35, why: 'Paid monthly and can stop' },
  'ssa.retirement': { window: 35, why: 'Paid monthly and can stop' },
  'ssa.benefit': { window: 35, why: 'The amount changes with each adjustment' },
  'ssa.ssn-match': { why: 'A number and name on file' },
  'ssa.payee': { window: 90, why: 'A payee can be replaced' },
  'dod.active': { window: 30, why: 'Duty status changes' },
  'dod.dependent': { window: 30, why: 'Dependent status changes' },
  'dod.reserve': { window: 30, why: 'Duty status changes' },
  'dod.retired': { why: 'Retirement is permanent' },
};

export function freshness(f: Fact): Freshness {
  const found = FRESH[`${f.agency}.${f.attribute}`];
  if (!found) throw new Error('No freshness rule');
  return found;
}

export const DAY = 86400000;
export const dayOf = (ms: number) => Math.floor(ms / DAY);
export const factsFrom = (agency: AgencyId) => FACTS.filter((f) => f.agency === agency);
export const attributeKey = (f: Fact) => `${f.agency}.${f.attribute}`;
export const attributeBits = (f: Fact) => (f.shape === 'status' ? 1 : f.bits);

export const dollars = (amount: number) => '$' + amount.toLocaleString('en-US');

/** Every line a request may carry, the picker’s first. A request names one by its place here, so add to the end. */
export const everyLine = (f: ThresholdFact) => [...f.lines, ...(f.programs ?? [])];

export function lineLabel(f: ThresholdFact, { limit, under }: Line) {
  switch (f.unit) {
    case 'age': return under ? `Under ${limit}` : `${limit} or older`;
    case 'dollars': return under ? `Under ${dollars(limit)}` : `${dollars(limit)} or more`;
    case 'monthly': return under ? `Under ${dollars(limit)} a month` : `${dollars(limit)} a month or more`;
    case 'people': return `${limit} or more people`;
    case 'percent': return `${limit}% or more`;
  }
}

export function lineChip(f: ThresholdFact, { limit, under }: Line) {
  switch (f.unit) {
    case 'age': return under ? `Under ${limit}` : `${limit}+`;
    case 'dollars': case 'monthly': return `Under ${dollars(limit)}`;
    case 'people': return `${limit}+`;
    case 'percent': return `${limit}%`;
  }
}

export type Coming = { name: string; source: string; why: string };

export const COMING: { title: string; about: string; facts: Coming[] }[] = [
  {
    title: 'Other federal agencies',
    about: 'Each has one clear source. None is drawn yet.',
    facts: [
      { name: 'Enrolled in Medicare, Part A or B', source: 'CMS', why: 'Providers, supplemental insurers' },
      { name: 'Receives a Pell Grant', source: 'Education', why: 'Broadband and museum discounts' },
      { name: 'Enrolled at least half time', source: 'Education, schools', why: 'Loan deferment, student discounts' },
      { name: 'Federal employee or retiree', source: 'OPM', why: 'Lenders, discounts' },
      { name: 'Registered with Selective Service', source: 'Selective Service', why: 'Federal jobs, student aid in some states' },
      { name: 'Trusted traveler membership', source: 'DHS', why: 'Airlines' },
      { name: 'Receives federal housing assistance', source: 'HUD, housing authorities', why: 'Lifeline, utility programs' },
      { name: 'Railroad retirement benefits', source: 'RRB', why: 'The same uses as Social Security' },
      { name: 'Current mailing address', source: 'USPS', why: 'Residency for local programs' },
    ],
  },
  {
    title: 'States, or higher stakes',
    about: 'These wait for each state, or a wrong answer costs too much.',
    facts: [
      { name: 'Enrolled in Medicaid', source: 'States, CMS', why: 'One connection per state' },
      { name: 'Enrolled in SNAP, WIC or TANF', source: 'States, USDA', why: 'One connection per state' },
      { name: 'Receives unemployment benefits', source: 'States, Labor', why: 'One connection per state' },
      { name: 'Licensed to drive', source: 'State DMVs', why: 'Comes with mobile driver’s licenses' },
      { name: 'State resident', source: 'States', why: 'Each state decides what counts' },
      { name: 'Professional license in good standing', source: 'State boards', why: 'Many boards in every state' },
      { name: 'Parent or guardian of a child', source: 'Vital records, courts', why: 'Sensitive, and no single source' },
      { name: 'Married to a named person', source: 'County clerks', why: 'One clerk at a time' },
      { name: 'U.S. citizen', source: 'State, SSA, DHS', why: 'A wrong answer costs a lot' },
      { name: 'Authorized to work', source: 'DHS, SSA', why: 'A wrong answer costs a lot' },
      { name: 'Lawful permanent resident', source: 'DHS', why: 'A wrong answer costs a lot' },
      { name: 'Enrolled member of a tribe', source: 'The tribe', why: 'The tribe is the source and must decide' },
    ],
  },
];
