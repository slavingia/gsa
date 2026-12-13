import { cardholder, listNames, type Child, type Persona } from '../data';

export const TODAY = 'Dec 13, 2026';

export const GROUPS = [
  { title: 'Income and work', icon: 'calc', ids: ['ssa', 'irs', 'labor', 'opm', 'railroad', 'wages'] },
  { title: 'Money and education', icon: 'bank', ids: ['education', 'fiscal', 'sba'] },
  { title: 'Identity and addresses', icon: 'id', ids: ['usps', 'birth', 'census', 'marriage', 'dmv'] },
  { title: 'Travel and citizenship', icon: 'plane', ids: ['state', 'cbp', 'tsa', 'uscis'] },
  { title: 'Military service', icon: 'building', ids: ['defense', 'archives', 'selective', 'va'] },
  { title: 'Health and support', icon: 'health', ids: ['medicare', 'fema', 'marketplace', 'hud', 'medicaid', 'snap'] },
] as const;

export type RecordId = (typeof GROUPS)[number]['ids'][number];
export type RecordGroup = (typeof GROUPS)[number];

export type AgencyFile = {
  agency: string;
  short: string;
  title: string;
  holds: string;
  today: string;
  updated: string;
  fields: Record<string, string>;
  private?: string;
};

export type Files = Partial<Record<RecordId, AgencyFile>>;

export const recordIds = GROUPS.flatMap<RecordId>((group) => group.ids);

export function isRecordId(id: unknown): id is RecordId {
  return recordIds.some((key) => key === id);
}

export function familyFields(children: Child[]): Record<string, string> {
  return children.length ? { 'Parent of': listNames(children.map((c) => c.name)) } : {};
}

export function sampleFiles(person: Persona): Files {
  const { name, identity, born, children } = person;
  const jordan = person.id === 'jordan';
  const { currentAddress, idAddress, oldName } = identity;
  const prior = oldName?.name ?? name;
  const files: Record<RecordId, AgencyFile> = {
    ssa: {
      agency: 'Social Security', short: 'SSA', title: children.length ? 'Earnings and family' : 'Name and earnings',
      holds: 'Your name, Social Security number record, earnings and benefit status. Some applications also name parents.',
      today: 'Review earnings in my Social Security. A signed family link is a proposal.',
      updated: 'Dec 2, 2026',
      fields: { Name: name, '2025 earnings': jordan ? '$74,820' : '$46,250', '2024 earnings': jordan ? '$69,560' : '$42,180', '2023 earnings': jordan ? '$61,300' : '$38,460', ...familyFields(children) },
    },
    irs: {
      agency: 'Internal Revenue Service', short: 'IRS', title: 'Income and account',
      holds: 'Wage and income forms, return and account transcripts, payments and your mailing address.',
      today: 'Download transcripts in your IRS account. Tax information has special disclosure rules.',
      updated: 'Nov 24, 2026',
      fields: { Name: prior, 'Mailing address': jordan ? idAddress : currentAddress, 'Tax year': '2025', 'W-2 wages': jordan ? '$74,820' : '$46,250', 'Adjusted gross income': jordan ? '$72,410' : '$45,050' },
    },
    labor: {
      agency: 'Department of Labor', short: 'Labor', title: 'Work injury decision',
      holds: 'Federal workers’ compensation case documents and decisions.',
      today: 'Use ECOMP to save a copy of your federal claim file.',
      updated: 'May 8, 2025',
      fields: { Name: name, Program: 'Federal workers’ compensation', Decision: 'Claim accepted', 'Decision date': 'May 8, 2025' },
      private: 'This copy leaves out medical reports. Keep the decision for your records.',
    },
    opm: {
      agency: 'OPM and agency HR', short: 'OPM', title: 'Federal employment',
      holds: 'OPM collects workforce data and handles retirement. Your employer keeps your personnel file.',
      today: 'Ask your agency’s HR office for your SF-50. Retirees can get annuity statements from OPM.',
      updated: 'Oct 1, 2026',
      fields: { Name: name, Agency: 'Internal Revenue Service', 'Civilian service': 'Since Feb 2023', Schedule: 'Full time', Source: 'Agency HR · SF-50' },
      private: 'This personnel summary stays here. The Federal employee card can prove you work for the government.',
    },
    railroad: {
      agency: 'Railroad Retirement Board', short: 'RRB', title: 'Railroad service',
      holds: 'Credited months and compensation from your former railroad job.',
      today: 'Print a service and compensation statement in myRRB or request one by mail.',
      updated: 'Jun 14, 2017',
      fields: { Name: name, Year: '2016', 'Months credited': '7', Compensation: '$25,650' },
      private: 'This statement covers a past job. No office in the sample needs those wages.',
    },
    wages: {
      agency: 'State unemployment office', short: 'Unemployment', title: 'Quarterly wages',
      holds: 'Wages employers reported to the state and unemployment insurance decisions.',
      today: 'Ask your state for your records. A benefit determination can list the wages used.',
      updated: 'Jan 10, 2023',
      fields: { Name: name, 'Jan – Mar 2022': '$12,550', 'Apr – Jun 2022': '$12,550', 'Jul – Sep 2022': '$13,100', 'Oct – Dec 2022': '$8,290' },
      private: 'These past wages were used for a state decision. There’s no request for them here.',
    },
    education: {
      agency: 'Department of Education', short: 'Education', title: 'Student loan balance',
      holds: 'Your federal student loans, grants, repayment plan and borrower name.',
      today: 'Check My Loans on StudentAid.gov. Your servicer sends the bill.',
      updated: 'Dec 6, 2026',
      fields: { Name: prior, Balance: jordan ? '$8,430' : '$3,125', Principal: jordan ? '$8,315' : '$3,100', Interest: jordan ? '$115' : '$25', Loan: 'Direct Subsidized', Plan: jordan ? 'Standard' : 'Graduated' },
      private: 'Ask your servicer for a current payoff amount.',
    },
    fiscal: {
      agency: 'Treasury’s Fiscal Service', short: 'Fiscal Service', title: 'Savings bond',
      holds: 'Treasury payments, savings bonds and some debts referred for collection.',
      today: 'View your bonds in TreasuryDirect. Ask the creditor agency about a debt.',
      updated: 'Dec 1, 2026',
      fields: { Owner: name, Series: jordan ? 'Series I' : 'Series EE', Issued: jordan ? 'Aug 2020' : 'May 2022', 'Purchase amount': jordan ? '$500' : '$200', 'Held in': 'TreasuryDirect' },
      private: 'A bond statement is for your reference. It carries no payment instructions.',
    },
    sba: {
      agency: 'Small Business Administration', short: 'SBA', title: 'Disaster loan',
      holds: 'Your home disaster loan, statements, balance and next payment date.',
      today: 'View supported loans and their statements in the SBA Loan Portal.',
      updated: 'Dec 1, 2026',
      fields: { Borrower: name, Type: 'Home disaster loan', Balance: '$2,460', 'Next payment': 'Jan 4, 2027', Status: 'Current' },
      private: 'This statement stays with you. A disaster loan is separate from a FEMA grant.',
    },
    usps: {
      agency: 'U.S. Postal Service', short: 'USPS', title: 'Mail forwarding',
      holds: 'The old and new mailing addresses on your change of address order.',
      today: 'Manage your order with the confirmation code and your new ZIP Code.',
      updated: 'Nov 12, 2026',
      fields: { Name: name, From: idAddress, 'Mailing address': currentAddress, 'Start date': 'Nov 16, 2026' },
    },
    birth: {
      agency: 'State birth records office', short: 'Birth records', title: 'Birth record',
      holds: 'Your registered name, birthplace and birth date.',
      today: 'Request a certified copy from the office where you were born.',
      updated: 'Apr 25, 1988',
      fields: { 'Name at birth': name, 'Date of birth': born, 'Birth state': 'Ohio', Registered: 'Apr 25, 1988' },
      private: 'This extract omits parent details. An office may still require a certified copy.',
    },
    census: {
      agency: 'Census Bureau', short: 'Census', title: 'Age search transcript',
      holds: 'Confidential census answers. An age search can return a limited transcript about you.',
      today: 'You can request a paid age search on Form BC-600 and direct the result to an agency.',
      updated: 'Sep 18, 2026',
      fields: { Name: jordan ? name : prior, 'Census year': '2020', 'Age on April 1': jordan ? '31' : '23', 'Relation to householder': 'Self' },
      private: 'Household answers cannot go to the IRS for an address check. Your own transcript is separate.',
    },
    marriage: {
      agency: 'Marriage records office', short: 'Marriage records', title: 'Marriage record',
      holds: 'A record of the marriage where it took place.',
      today: 'Contact the vital records office in the state where you married.',
      updated: jordan ? 'Jun 6, 2015' : 'May 17, 2024',
      fields: { 'Name at marriage': prior, Recorded: jordan ? 'Jun 6, 2015' : 'May 17, 2024', State: jordan ? 'Ohio' : 'Texas' },
      private: 'This confirms a past event. It can’t show whether you’re still married.',
    },
    dmv: {
      agency: 'State DMV', short: 'DMV', title: 'Driving record',
      holds: 'Your license class, driving status, birth date and the address on the license.',
      today: 'Order a driving record from your state DMV. Ask that office to fix a mistake.',
      updated: 'Oct 16, 2026',
      fields: { 'Name on license': cardholder('license', person), 'Date of birth': jordan ? '04/21/1988' : '09/13/1996', 'Printed address': idAddress, Class: 'D', Status: 'Valid' },
      private: 'Check this date before sharing. A mistake here could spread to another office.',
    },
    state: {
      agency: 'State Department', short: 'State', title: 'Passport record',
      holds: 'Your passport application and issuance record. Entry and exit history is separate.',
      today: 'Request a copy of your passport records in writing from the State Department.',
      updated: jordan ? 'Mar 16, 2023' : 'Jun 11, 2024',
      fields: { Name: name, 'Date of birth': born, Nationality: 'United States', Document: 'Passport book', 'Valid through': 'Mar 2033' },
    },
    cbp: {
      agency: 'Customs and Border Protection', short: 'CBP', title: 'Travel history',
      holds: 'International travel records and, for members, Trusted Traveler information.',
      today: 'Ask CBP for travel records through FOIA. Check membership in your Trusted Traveler account.',
      updated: jordan ? 'Aug 7, 2026' : 'Mar 27, 2026',
      fields: { Name: name, Arrival: jordan ? 'Aug 7, 2026' : 'Mar 27, 2026', 'Port of entry': jordan ? 'New York · JFK' : 'Atlanta · ATL', 'Trusted Traveler': jordan ? 'Global Entry member' : 'No membership' },
      private: 'This extract shows one trip. The passport record can be used separately.',
    },
    tsa: {
      agency: 'Transportation Security Administration', short: 'TSA', title: 'PreCheck enrollment',
      holds: 'Your previous TSA PreCheck enrollment and expiration date.',
      today: 'Ask TSA or your enrollment provider about your status or expiration date.',
      updated: 'Jul 16, 2025',
      fields: { Name: name, Program: 'TSA PreCheck', Enrollment: 'Expired', 'End date': 'Jul 16, 2025' },
      private: 'That enrollment has expired. Your separate Global Entry membership is with CBP.',
    },
    uscis: {
      agency: 'Citizenship and Immigration Services', short: 'USCIS', title: jordan ? 'Petition notice' : 'Naturalization record',
      holds: 'Immigration and naturalization files, including applications and decision notices.',
      today: 'Request your records through USCIS. Replacing a certificate takes a separate application.',
      updated: jordan ? 'Aug 12, 2021' : 'May 4, 2018',
      fields: jordan
        ? { Petitioner: name, Petition: 'Form I-130', Status: 'Received', 'Receipt date': 'Aug 12, 2021' }
        : { 'Name at the time': prior, 'Record type': 'Naturalization', 'Oath date': 'May 4, 2018' },
      private: 'This is one notice from a private file. It stays in the wallet.',
    },
    defense: {
      agency: 'Department of Defense', short: 'Defense', title: jordan ? 'Service record' : 'Active duty record',
      holds: 'Your service branch, dates, duty status and personnel documents.',
      today: 'Request available personnel documents through milConnect.',
      updated: jordan ? 'Aug 31, 2014' : 'Nov 30, 2026',
      fields: { Name: name, Branch: jordan ? 'Navy' : 'Army', 'Service began': jordan ? 'Sep 1, 2008' : 'Jul 10, 2017', ...(jordan ? { 'Service ended': 'Aug 31, 2014' } : { Rank: 'Sergeant' }), Status: jordan ? 'Separated' : 'Active duty' },
    },
    archives: {
      agency: 'National Archives', short: 'Archives', title: 'Discharge papers',
      holds: 'A copy of your DD 214 from the National Personnel Records Center.',
      today: 'Request military records online or with SF 180. The office depends on service and date.',
      updated: 'Mar 3, 2023',
      fields: { Name: name, Document: 'DD 214', Branch: 'Navy', 'Separation date': 'Aug 31, 2014', 'Character of service': 'Honorable' },
      private: 'Keep the discharge paper here. The Defense record can confirm service dates without all these details.',
    },
    selective: {
      agency: 'Selective Service System', short: 'Selective Service', title: 'Registration letter',
      holds: 'The number and date of your Selective Service registration.',
      today: 'Verify your registration online and print an official letter.',
      updated: jordan ? 'Apr 24, 2006' : 'Sep 6, 2014',
      fields: { 'Registered as': prior, Status: 'Registered', 'Registration date': jordan ? 'Apr 24, 2006' : 'Sep 6, 2014' },
      private: 'Your number stays hidden. No office in the sample needs a registration letter.',
    },
    va: {
      agency: 'Veterans Affairs', short: 'VA', title: 'Disability rating',
      holds: 'Service details, a combined disability rating, benefits, mailing address and health records.',
      today: 'Check your rating and download benefit letters at VA.gov. Medical records are separate.',
      updated: 'Oct 9, 2026',
      fields: { Name: name, 'Combined rating': '40%', 'Effective date': 'Aug 1, 2025', 'Mailing address': idAddress, 'Benefit type': 'Disability compensation' },
    },
    medicare: {
      agency: 'Medicare · CMS', short: 'Medicare', title: 'Medicare enrollment',
      holds: 'Your coverage dates and Medicare claims. This copy leaves claims out.',
      today: 'Print your card from Medicare.gov. You can download or share claims separately.',
      updated: 'Nov 8, 2026',
      fields: { Name: name, 'Part A · hospital': 'Jul 1, 2022', 'Part B · medical': 'Jul 1, 2022', Coverage: 'Active' },
    },
    fema: {
      agency: 'FEMA', short: 'FEMA', title: 'Disaster aid letter',
      holds: 'Your application for disaster assistance, decision and correspondence.',
      today: 'See status and letters in your DisasterAssistance.gov account.',
      updated: 'Aug 19, 2024',
      fields: { Applicant: name, 'Assistance type': 'Home repair', Decision: 'Approved', 'Letter date': 'Aug 19, 2024' },
      private: 'Keep this letter for reference. It’s separate from the SBA loan.',
    },
    marketplace: {
      agency: 'HealthCare.gov', short: 'Marketplace', title: 'Marketplace coverage',
      holds: 'The months and premiums on a past Marketplace plan.',
      today: 'Download Form 1095-A in your Marketplace account for the year it covered.',
      updated: 'Jan 20, 2023',
      fields: { Name: name, Statement: 'Form 1095-A', 'Coverage year': '2022', 'Months covered': 'January – June' },
      private: 'A past plan can’t verify coverage today. This copy is just for your records.',
    },
    hud: {
      agency: 'HUD and local housing', short: 'HUD', title: 'Housing assistance',
      holds: 'A tenant report from your former housing authority for rental assistance.',
      today: 'Ask HUD for your own records under the Privacy Act. The housing authority has a separate file.',
      updated: 'Apr 30, 2019',
      fields: { Tenant: name, Program: 'Housing Choice Voucher', 'First month': 'Sep 2017', 'Last month': 'Apr 2019' },
      private: 'This is a past rental record. Other household members’ details stay out.',
    },
    medicaid: {
      agency: 'State Medicaid office', short: 'Medicaid', title: 'Medicaid coverage',
      holds: 'Your former Medicaid enrollment and payment records.',
      today: 'Ask the state for your records. Access to coverage letters and claims varies.',
      updated: 'Dec 31, 2020',
      fields: { Member: name, Coverage: 'Medicaid', 'First month': 'May 2020', 'Last month': 'Dec 2020' },
      private: 'Coverage ended. This document leaves medical claims out.',
    },
    snap: {
      agency: 'State SNAP office', short: 'SNAP', title: 'Food assistance',
      holds: 'Your past SNAP approval notice and household budget.',
      today: 'Ask your caseworker for a copy of the approval notice or budget.',
      updated: 'Nov 30, 2020',
      fields: { Name: name, Program: 'SNAP', 'First month': 'May 2020', 'Last month': 'Nov 2020' },
      private: 'The notice covers a past benefit. It stays here without any household budget details.',
    },
  };
  if (jordan) return files;
  const ids: RecordId[] = ['ssa', 'irs', 'education', 'fiscal', 'usps', 'census', 'marriage', 'dmv', 'state', 'cbp', 'uscis', 'defense', 'selective'];
  return Object.fromEntries(ids.map((id) => [id, files[id]]));
}
