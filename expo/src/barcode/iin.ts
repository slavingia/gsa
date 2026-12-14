// Who issued a license, from the Issuer Identification Number at the start of its barcode. AAMVA gives each US
// state and territory and each Canadian province and territory its own IIN.

export type Jurisdiction = { name: string; code: string; country: 'US' | 'CA' };

const US = (name: string, code: string): Jurisdiction => ({ name, code, country: 'US' });
const CA = (name: string, code: string): Jurisdiction => ({ name, code, country: 'CA' });

export const IIN: Record<string, Jurisdiction> = {
  '636000': US('Virginia', 'VA'),
  '636001': US('New York', 'NY'),
  '636002': US('Massachusetts', 'MA'),
  '636003': US('Maryland', 'MD'),
  '636004': US('North Carolina', 'NC'),
  '636005': US('South Carolina', 'SC'),
  '636006': US('Connecticut', 'CT'),
  '636007': US('Louisiana', 'LA'),
  '636008': US('Montana', 'MT'),
  '636009': US('New Mexico', 'NM'),
  '636010': US('Florida', 'FL'),
  '636011': US('Delaware', 'DE'),
  '636012': CA('Ontario', 'ON'),
  '636013': CA('Nova Scotia', 'NS'),
  '636014': US('California', 'CA'),
  '636015': US('Texas', 'TX'),
  '636016': CA('Newfoundland and Labrador', 'NL'),
  '636017': CA('New Brunswick', 'NB'),
  '636018': US('Iowa', 'IA'),
  '636019': US('Guam', 'GU'),
  '636020': US('Colorado', 'CO'),
  '636021': US('Arkansas', 'AR'),
  '636022': US('Kansas', 'KS'),
  '636023': US('Ohio', 'OH'),
  '636024': US('Vermont', 'VT'),
  '636025': US('Pennsylvania', 'PA'),
  '636026': US('Arizona', 'AZ'),
  '636027': US('U.S. Department of State', 'DS'),
  '636028': CA('British Columbia', 'BC'),
  '636029': US('Oregon', 'OR'),
  '636030': US('Missouri', 'MO'),
  '636031': US('Wisconsin', 'WI'),
  '636032': US('Michigan', 'MI'),
  '636033': US('Alabama', 'AL'),
  '636034': US('North Dakota', 'ND'),
  '636035': US('Illinois', 'IL'),
  '636036': US('New Jersey', 'NJ'),
  '636037': US('Indiana', 'IN'),
  '636038': US('Minnesota', 'MN'),
  '636039': US('New Hampshire', 'NH'),
  '636040': US('Utah', 'UT'),
  '636041': US('Maine', 'ME'),
  '636042': US('South Dakota', 'SD'),
  '636043': US('District of Columbia', 'DC'),
  '636044': CA('Saskatchewan', 'SK'),
  '636045': US('Washington', 'WA'),
  '636046': US('Kentucky', 'KY'),
  '636047': US('Hawaii', 'HI'),
  '636048': CA('Manitoba', 'MB'),
  '636049': US('Nevada', 'NV'),
  '636050': US('Idaho', 'ID'),
  '636051': US('Mississippi', 'MS'),
  '636052': US('Rhode Island', 'RI'),
  '636053': US('Tennessee', 'TN'),
  '636054': US('Nebraska', 'NE'),
  '636055': US('Georgia', 'GA'),
  '636058': US('Oklahoma', 'OK'),
  '636059': US('Alaska', 'AK'),
  '636060': US('Wyoming', 'WY'),
  '636061': US('West Virginia', 'WV'),
  '636062': US('U.S. Virgin Islands', 'VI'),
  '604426': CA('Prince Edward Island', 'PE'),
  '604427': US('American Samoa', 'AS'),
  '604428': CA('Quebec', 'QC'),
  '604429': CA('Yukon', 'YT'),
  '604430': US('Northern Mariana Islands', 'MP'),
  '604431': US('Puerto Rico', 'PR'),
  '604432': CA('Alberta', 'AB'),
  '604433': CA('Nunavut', 'NU'),
  '604434': CA('Northwest Territories', 'NT'),
};

const BY_CODE = new Map(Object.values(IIN).map((j) => [j.code, j]));

/** The issuer for an IIN, or for a two-letter state or province code. */
export function jurisdictionOf(key: string): Jurisdiction | null {
  return IIN[key] ?? BY_CODE.get(key.toUpperCase()) ?? null;
}
