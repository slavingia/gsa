// How much of what people fill in this format holds, counted from public figures (Sahil, 2027-01-01: “Keep going
// expansively supporting 99.99% of forms by use”). A count here is how often a form is filed in a year, never how good
// our version of it is. schema/coverage.json and the table on schema/index.html both come from this list.

/**
 * `written`: in schema/examples, for the ordinary case, with what it leaves out named in the form. `part`: written for
 * the simplest case only. `likely`: it should need nothing the format lacks, and nobody has written it. `no`: it needs
 * something the format does not have.
 */
export type Status = 'written' | 'part' | 'likely' | 'no';
type Row = { form: string; who: string; yearly: number | null; /** What the number is, when it is not a plain count of forms filed in a year. */ note?: string; source: string; status: Status; example?: string; business?: true };

const IRS = 'https://www.irs.gov/pub/irs-prior/p6292--092026.pdf';
const SNAP = 'https://public-inspection.federalregister.gov/2026-23986.pdf';
const UI = 'https://www.dol.gov/index.php/newsroom/releases/eta/eta20261029';
const MEDICAID = 'https://www.medicaid.gov/resources-for-states/downloads/eligib-oper-and-enrol-snap-aug2026.pdf';
const SSA = 'https://www.federalregister.gov/documents/2026/09/24/2026-19573/agency-information-collection-activities-comment-request';
const SSA2 = 'https://www.govinfo.gov/content/pkg/FR-2026-02-26/pdf/2026-03843.pdf';

export const COVERAGE: Row[] = [
  { form: 'Vehicle registration renewal', who: 'States', yearly: 298_000_000, note: 'Registered vehicles in 2024, as if each were renewed once a year. Some states renew for longer.', source: 'https://www.fhwa.dot.gov/policyinformation/pubs/our_nations_highways_2026/beginnings_to_today.cfm', status: 'written', example: 'ny-mv-82' },
  { form: 'Individual tax return (1040)', who: 'IRS', yearly: 161_465_322, source: 'https://www.irs.gov/pub/irs-pdf/p55b.pdf', status: 'part', example: 'irs-1040' },
  { form: 'Voter registration', who: 'States', yearly: 105_572_138, note: 'Half of the 211,144,275 transactions in two years. More than half came through a motor vehicle office or were automatic.', source: 'https://www.eac.gov/sites/default/files/2026-07/2024_EAVS_Data_Brief_US.pdf', status: 'written', example: 'eac-voter' },
  { form: 'Weekly unemployment claim', who: 'States', yearly: 78_004_056, note: 'One week of 2026 (1,500,078) times 52.', source: UI, status: 'written', example: 'utah-weekly-claim' },
  { form: 'Medicaid and CHIP renewal', who: 'States', yearly: 63_482_304, note: 'Renewals due in August 2026 (5,290,192) times 12. Many finish without a form.', source: MEDICAID, status: 'written', example: 'cms-renewal' },
  { form: 'Employment eligibility (I-9)', who: 'USCIS', yearly: 62_063_950, source: 'https://www.federalregister.gov/documents/2026/05/18/2026-09846/agency-information-collection-activities-extension-without-change-of-a-currently-approved-collection', status: 'written', example: 'uscis-i-9' },
  { form: 'Withholding certificate (W-4)', who: 'IRS', yearly: 62_063_950, note: 'No count was found. This is the I-9’s, because both are filled in when someone is hired.', source: 'https://www.federalregister.gov/documents/2026/05/18/2026-09846/agency-information-collection-activities-extension-without-change-of-a-currently-approved-collection', status: 'written', example: 'irs-w-4' },
  { form: 'Student aid (FAFSA)', who: 'Education', yearly: 32_946_253, note: 'Responses, which count each person who fills in a part.', source: 'https://www.federalregister.gov/documents/2026/05/26/2026-10428/agency-information-collection-activities-submission-to-the-office-of-management-and-budget-for', status: 'part', example: 'ed-fafsa' },
  { form: 'Medicaid and CHIP application', who: 'States', yearly: 27_600_000, note: 'About 2.3 million in August 2026, times 12.', source: MEDICAID, status: 'part', example: 'cms-short-form' },
  { form: 'Passport', who: 'State Department', yearly: 27_300_000, note: 'Passports issued in fiscal 2025. The renewal is written. A first passport is applied for in person.', source: 'https://usafacts.org/answers/how-many-us-passports-are-issued-each-year/', status: 'part', example: 'state-ds-82' },
  { form: 'SNAP application', who: 'States', yearly: 21_036_951, source: SNAP, status: 'written', example: 'utah-snap' },
  { form: 'More time to file (4868)', who: 'IRS', yearly: 19_870_995, source: IRS, status: 'written', example: 'irs-4868' },
  { form: 'SNAP recertification', who: 'States', yearly: 14_084_585, source: SNAP, status: 'written', example: 'ri-snap-2' },
  { form: 'SNAP periodic report', who: 'States', yearly: 13_681_783, source: SNAP, status: 'written', example: 'ca-sar-7' },
  { form: 'Estimated tax (1040-ES)', who: 'IRS', yearly: 13_315_355, source: IRS, status: 'written', example: 'irs-1040-es' },
  { form: 'New unemployment claim', who: 'States', yearly: 9_300_252, note: 'One week of 2026 (178,851) times 52.', source: UI, status: 'written', example: 'nc-ncui-500' },
  { form: 'SNAP change report', who: 'States', yearly: 8_481_696, source: SNAP, status: 'written', example: 'utah-475' },
  { form: 'Social Security card (SS-5)', who: 'SSA', yearly: 6_900_000, note: 'Replacement cards asked for in 2021, the last year found.', source: 'https://www.uschamber.com/assets/documents/Government-Digitization-Transforming-Government-to-Better-Serve-Americans.pdf', status: 'written', example: 'ssa-ss-5' },
  { form: 'Amended tax return (1040-X)', who: 'IRS', yearly: 5_966_136, source: IRS, status: 'no' },
  { form: 'SNAP monthly report', who: 'States', yearly: 3_455_507, note: 'No state’s form for it was found to write from.', source: SNAP, status: 'likely' },
  { form: 'Function report (SSA-3373)', who: 'SSA', yearly: 1_812_929, source: SSA, status: 'written', example: 'ssa-3373' },
  { form: 'Representative payee (SSA-11)', who: 'SSA', yearly: 1_677_379, note: 'Written from SSA’s manual, because the form itself could not be read.', source: SSA2, status: 'part', example: 'ssa-11' },
  { form: 'Nonresident tax return (1040-NR)', who: 'IRS', yearly: 929_597, source: IRS, status: 'no' },
  { form: 'Function report by someone else (SSA-3380)', who: 'SSA', yearly: 635_620, source: SSA, status: 'written', example: 'ssa-3380' },
  { form: 'Student’s statement (SSA-1372)', who: 'SSA', yearly: 433_186, source: SSA2, status: 'written', example: 'ssa-1372' },
  { form: 'Gift tax return (709)', who: 'IRS', yearly: 311_332, source: IRS, status: 'no' },

  { form: 'Employer’s quarterly return (941)', who: 'IRS', yearly: 27_247_443, source: IRS, status: 'written', example: 'irs-941', business: true },
  { form: 'More time for a business return (7004)', who: 'IRS', yearly: 10_377_843, source: IRS, status: 'written', example: 'irs-7004', business: true },
  { form: 'Unemployment tax return (940)', who: 'IRS', yearly: 6_547_992, source: IRS, status: 'written', example: 'irs-940', business: true },
  { form: 'S corporation return (1120-S)', who: 'IRS', yearly: 6_154_614, source: IRS, status: 'no', business: true },
  { form: 'Employer identification number (SS-4)', who: 'IRS', yearly: 5_964_552, note: 'Business applications in December 2025 (497,046, seasonally adjusted) times 12. They are only some of the EIN applications.', source: 'https://www.census.gov/econ/bfs/pdf/historic/bfs_2025m12.pdf', status: 'written', example: 'irs-ss-4', business: true },
  { form: 'Partnership return (1065)', who: 'IRS', yearly: 5_215_815, source: IRS, status: 'no', business: true },
  { form: 'Estate and trust return (1041)', who: 'IRS', yearly: 3_187_009, source: IRS, status: 'no', business: true },
  { form: 'Corporation return (1120)', who: 'IRS', yearly: 1_877_352, source: IRS, status: 'no', business: true },
  { form: 'More time for a nonprofit (8868)', who: 'IRS', yearly: 1_303_047, source: IRS, status: 'written', example: 'irs-8868', business: true },
  { form: 'Heavy vehicle tax (2290)', who: 'IRS', yearly: 893_699, source: IRS, status: 'written', example: 'irs-2290', business: true },
  { form: 'S corporation election (2553)', who: 'IRS', yearly: 603_836, source: IRS, status: 'written', example: 'irs-2553', business: true },
  { form: '83(b) election (15620)', who: 'IRS', yearly: null, note: 'No count was found.', source: 'https://irs.gov/pub/irs-pdf/f15620.pdf', status: 'written', example: 'irs-15620', business: true },
  { form: 'Taxpayer number for a payer (W-9)', who: 'IRS', yearly: null, note: 'It goes to the payer and not the IRS, so nobody counts it.', source: 'https://www.irs.gov/forms-instructions-and-publications?find=w-&page=2', status: 'written', example: 'irs-w-9', business: true },
  { form: 'Driver’s license renewal', who: 'States', yearly: null, note: 'There are 240 million licensed drivers, and how often each renews differs by state.', source: 'https://www.fhwa.dot.gov/policyinformation/pubs/our_nations_highways_2026/beginnings_to_today.cfm', status: 'written', example: 'co-dr-2746' },
  { form: 'Customs declaration (6059B)', who: 'CBP', yearly: null, note: '337.5 million in 2017. Apps and kiosks have replaced much of it, and no newer count was found.', source: 'https://www.uschamber.com/assets/documents/Government-Digitization-Transforming-Government-to-Better-Serve-Americans.pdf', status: 'written', example: 'cbp-6059b' },
];

/** What share of the counted volume each status has, for one person's forms or a business's. */
export function shares(business: boolean) {
  const rows = COVERAGE.filter((r) => !!r.business === business && r.yearly !== null);
  const total = rows.reduce((n, r) => n + r.yearly!, 0);
  const of = (s: Status) => rows.filter((r) => r.status === s).reduce((n, r) => n + r.yearly!, 0) / total;
  return { total, written: of('written'), part: of('part'), likely: of('likely'), no: of('no') };
}
