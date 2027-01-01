# Which forms fit

Sahil asked for a format that supports “99.99% of forms by use”. This is how far it has got, measured. It is a personal
concept, and no agency named here has reviewed or agreed to it.

Of about 1.04 billion filings a year, in forms a person fills in and for which a public count was found:

- **75% are written**, for the ordinary case. Each form lists what it leaves out.
- **24% are written for the simplest case only.** Most of that is the income tax return.
- **0.3% should fit.** That is a guess from what the form is for. Nobody has written it.
- **0.7% don't fit.**

That is not 99.99% of forms. The list has 41 forms, and the federal government alone has
[9,881](https://www.uschamber.com/assets/documents/Government-Digitization-Transforming-Government-to-Better-Serve-Americans.pdf).
Most of the federal total of 107 billion responses a year is data that companies report in bulk, which nobody fills in by
hand, so it is left out. Forms for a business are counted apart: 76% of that volume is written and 24% doesn't fit.

Two numbers carry a lot of weight. Vehicle registration counts every registered vehicle as one renewal a year. Voter
registration counts every transaction, and more than half of those came through a motor vehicle office or were automatic.

The list is [`coverage.ts`](../../expo/src/hosted/coverage.ts), which also writes `schema/coverage.json`.

| Form | Filed in a year | Here |
| --- | --- | --- |
| Vehicle registration renewal | [298,000,000](https://www.fhwa.dot.gov/policyinformation/pubs/our_nations_highways_2026/beginnings_to_today.cfm). Registered vehicles in 2024, as if each were renewed once a year. Some states renew for longer. | [Written](../../schema/examples/ny-mv-82.ts) |
| Individual tax return (1040) | [161,465,322](https://www.irs.gov/pub/irs-pdf/p55b.pdf) | [Simplest case](../../schema/examples/irs-1040.ts) |
| Voter registration | [105,572,138](https://www.eac.gov/sites/default/files/2026-07/2024_EAVS_Data_Brief_US.pdf). Half of the 211,144,275 transactions in two years. More than half came through a motor vehicle office or were automatic. | [Written](../../schema/examples/eac-voter.ts) |
| Weekly unemployment claim | [78,004,056](https://www.dol.gov/index.php/newsroom/releases/eta/eta20261029). One week of 2026 (1,500,078) times 52. | [Written](../../schema/examples/utah-weekly-claim.ts) |
| Medicaid and CHIP renewal | [63,482,304](https://www.medicaid.gov/resources-for-states/downloads/eligib-oper-and-enrol-snap-aug2026.pdf). Renewals due in August 2026 (5,290,192) times 12. Many finish without a form. | [Written](../../schema/examples/cms-renewal.ts) |
| Employment eligibility (I-9) | [62,063,950](https://www.federalregister.gov/documents/2026/05/18/2026-09846/agency-information-collection-activities-extension-without-change-of-a-currently-approved-collection) | [Written](../../schema/examples/uscis-i-9.ts) |
| Withholding certificate (W-4) | [62,063,950](https://www.federalregister.gov/documents/2026/05/18/2026-09846/agency-information-collection-activities-extension-without-change-of-a-currently-approved-collection). No count was found. This is the I-9’s, because both are filled in when someone is hired. | [Written](../../schema/examples/irs-w-4.ts) |
| Student aid (FAFSA) | [32,946,253](https://www.federalregister.gov/documents/2026/05/26/2026-10428/agency-information-collection-activities-submission-to-the-office-of-management-and-budget-for). Responses, which count each person who fills in a part. | [Simplest case](../../schema/examples/ed-fafsa.ts) |
| Medicaid and CHIP application | [27,600,000](https://www.medicaid.gov/resources-for-states/downloads/eligib-oper-and-enrol-snap-aug2026.pdf). About 2.3 million in August 2026, times 12. | [Simplest case](../../schema/examples/cms-short-form.ts) |
| Passport | [27,300,000](https://usafacts.org/answers/how-many-us-passports-are-issued-each-year/). Passports issued in fiscal 2025. The renewal is written. A first passport is applied for in person. | [Simplest case](../../schema/examples/state-ds-82.ts) |
| SNAP application | [21,036,951](https://public-inspection.federalregister.gov/2026-23986.pdf) | [Written](../../schema/examples/utah-snap.ts) |
| More time to file (4868) | [19,870,995](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-4868.ts) |
| SNAP recertification | [14,084,585](https://public-inspection.federalregister.gov/2026-23986.pdf) | [Written](../../schema/examples/ri-snap-2.ts) |
| SNAP periodic report | [13,681,783](https://public-inspection.federalregister.gov/2026-23986.pdf) | [Written](../../schema/examples/ca-sar-7.ts) |
| Estimated tax (1040-ES) | [13,315,355](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-1040-es.ts) |
| New unemployment claim | [9,300,252](https://www.dol.gov/index.php/newsroom/releases/eta/eta20261029). One week of 2026 (178,851) times 52. | [Written](../../schema/examples/nc-ncui-500.ts) |
| SNAP change report | [8,481,696](https://public-inspection.federalregister.gov/2026-23986.pdf) | [Written](../../schema/examples/utah-475.ts) |
| Social Security card (SS-5) | [6,900,000](https://www.uschamber.com/assets/documents/Government-Digitization-Transforming-Government-to-Better-Serve-Americans.pdf). Replacement cards asked for in 2021, the last year found. | [Written](../../schema/examples/ssa-ss-5.ts) |
| Amended tax return (1040-X) | [5,966,136](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| SNAP monthly report | [3,455,507](https://public-inspection.federalregister.gov/2026-23986.pdf). No state’s form for it was found to write from. | Should fit |
| Function report (SSA-3373) | [1,812,929](https://www.federalregister.gov/documents/2026/09/24/2026-19573/agency-information-collection-activities-comment-request) | [Written](../../schema/examples/ssa-3373.ts) |
| Representative payee (SSA-11) | [1,677,379](https://www.govinfo.gov/content/pkg/FR-2026-02-26/pdf/2026-03843.pdf). Written from SSA’s manual, because the form itself could not be read. | [Simplest case](../../schema/examples/ssa-11.ts) |
| Nonresident tax return (1040-NR) | [929,597](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| Function report by someone else (SSA-3380) | [635,620](https://www.federalregister.gov/documents/2026/09/24/2026-19573/agency-information-collection-activities-comment-request) | [Written](../../schema/examples/ssa-3380.ts) |
| Student’s statement (SSA-1372) | [433,186](https://www.govinfo.gov/content/pkg/FR-2026-02-26/pdf/2026-03843.pdf) | [Written](../../schema/examples/ssa-1372.ts) |
| Gift tax return (709) | [311,332](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| Employer’s quarterly return (941) (business) | [27,247,443](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-941.ts) |
| More time for a business return (7004) (business) | [10,377,843](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-7004.ts) |
| Unemployment tax return (940) (business) | [6,547,992](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-940.ts) |
| S corporation return (1120-S) (business) | [6,154,614](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| Employer identification number (SS-4) (business) | [5,964,552](https://www.census.gov/econ/bfs/pdf/historic/bfs_2025m12.pdf). Business applications in December 2025 (497,046, seasonally adjusted) times 12. They are only some of the EIN applications. | [Written](../../schema/examples/irs-ss-4.ts) |
| Partnership return (1065) (business) | [5,215,815](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| Estate and trust return (1041) (business) | [3,187,009](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| Corporation return (1120) (business) | [1,877,352](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | Doesn’t fit |
| More time for a nonprofit (8868) (business) | [1,303,047](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-8868.ts) |
| Heavy vehicle tax (2290) (business) | [893,699](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-2290.ts) |
| S corporation election (2553) (business) | [603,836](https://www.irs.gov/pub/irs-prior/p6292--092026.pdf) | [Written](../../schema/examples/irs-2553.ts) |
| 83(b) election (15620) (business) | [not counted](https://irs.gov/pub/irs-pdf/f15620.pdf). No count was found. | [Written](../../schema/examples/irs-15620.ts) |
| Taxpayer number for a payer (W-9) (business) | [not counted](https://www.irs.gov/forms-instructions-and-publications?find=w-&page=2). It goes to the payer and not the IRS, so nobody counts it. | [Written](../../schema/examples/irs-w-9.ts) |
| Driver’s license renewal | [not counted](https://www.fhwa.dot.gov/policyinformation/pubs/our_nations_highways_2026/beginnings_to_today.cfm). There are 240 million licensed drivers, and how often each renews differs by state. | [Written](../../schema/examples/co-dr-2746.ts) |
| Customs declaration (6059B) | [not counted](https://www.uschamber.com/assets/documents/Government-Digitization-Transforming-Government-to-Better-Serve-Americans.pdf). 337.5 million in 2017. Apps and kiosks have replaced much of it, and no newer count was found. | [Written](../../schema/examples/cbp-6059b.ts) |

## Where the forms came from

Read January 1, 2027, through a tool that turns a page into text. Questions are shortened, and so are most of the words
people sign. Check each one against the real form before using it for anything.

| Form | Read from |
| --- | --- |
| IRS SS-4, December 2026 | [the form](https://www.irs.gov/pub/irs-pdf/fss4.pdf) and [its instructions](https://www.irs.gov/instructions/iss4) |
| IRS 15620, April 2025 | [the form](https://irs.gov/pub/irs-pdf/f15620.pdf). It can also be [filed online](https://www.sidley.com/en/insights/newsupdates/2025/08/83b-goes-digital-two-quirks-founders-should-know-before-you-click-submit) with the IRS |
| IRS 2553 | [a 2017 draft](https://www.irs.gov/pub/irs-dft/f2553--dft.pdf), the only copy that could be read |
| IRS W-9, March 2024 | [a company's filled-in copy](https://about.att.com/ecms/dam/sites/w9/2026-03/2026_W9_ATT_World_Personnel_Services_Inc._One_ATT_Way.pdf) |
| IRS 4868, 2026 | [the draft](https://www.irs.gov/pub/irs-dft/f4868--dft.pdf) |
| IRS 1040, 2026 | [an IRS test return](https://www.irs.gov/pub/irs-efile/ty26-1040-ats-scenario-12.pdf), and [the 2026 brackets, deductions and child tax credit](https://taxfoundation.org/data/all/federal/2026-tax-brackets/) |
| IRS W-4, 2027 | [the form](https://www.irs.gov/pub/irs-prior/fw4--2027.pdf) |
| IRS 941, March 2026 | [the form](https://www.irs.gov/pub/irs-pdf/f941.pdf) and [its instructions](https://www.irs.gov/pub/irs-pdf/i941.pdf). The math is checked against [an IRS test return](https://www.irs.gov/pub/irs-efile/941-test-scenario-3-ty2026.pdf) |
| IRS 940, 2026 | [the form](https://www.irs.gov/pub/irs-pdf/f940.pdf), [Schedule A](https://www.irs.gov/pub/irs-pdf/f940sa.pdf) and [the instructions](https://www.irs.gov/instructions/i940). Checked against [an IRS test return](https://www.irs.gov/pub/irs-efile/940-test-scenario-2-ty2026.pdf) |
| IRS 7004, December 2025 | [the form](https://www.irs.gov/pub/irs-pdf/f7004.pdf) and [its instructions](https://www.irs.gov/pub/irs-prior/i7004--2025.pdf) |
| IRS 8868, December 2026 | [the form](https://www.irs.gov/pub/irs-pdf/f8868.pdf) and [the January 2026 instructions](https://www.irs.gov/pub/irs-prior/i8868--2026.pdf) |
| IRS 2290, July 2026 | [the form](https://www.irs.gov/pub/irs-pdf/f2290.pdf) and [its instructions](https://www.irs.gov/instructions/i2290), whose tables the tax is checked against |
| USCIS I-9 | [a university's copy](https://www.odu.edu/sites/default/files/2025/documents/i9-form.pdf) |
| SSA SS-5 | [English](https://www.ssa.gov/forms/ss-5fs.pdf) and [Spanish](https://ssa.gov/forms/ss-5sp.pdf). Our Spanish covers part of it |
| State DS-82 | [the form](https://eforms.state.gov/Forms/ds82.pdf), and [the October 2026 fees](https://travel.state.gov/content/dam/tsg_aem/passports/documents/forms-fees/Passport_Fees_OCT_2026.pdf) |
| Voter registration | [the national form](https://www.eac.gov/sites/default/files/eac_assets/1/6/Federal_Voter_Registration_ENG.pdf) |
| FAFSA 2027–28 | [the form](https://studentaid.gov/sites/default/files/2027-28-fafsa-form.pdf) |
| Utah 61APP, January 2027 | [English](https://jobs.utah.gov/forms/61APP.pdf) and [Spanish](https://jobs.utah.gov/forms/61appsp.pdf) |
| Health coverage, short form | [the form](https://www.cms.gov/files/document/individual-short-formpdf.pdf) |
| Medicaid renewal | [the federal model form](https://www.medicaid.gov/state-resource-center/downloads/mac-learning-collaboratives/revised-model-renewal-form.pdf). Each state has its own |
| Rhode Island SNAP-2, March 2020 | [the form](https://dhs.ri.gov/Documents%20Forms/SNAP-2RecertificationFormRev03-20.pdf) |
| California SAR 7, December 2014 | [the form](https://www.cdss.ca.gov/cdssweb/entres/forms/english/sar7.pdf) |
| Utah 475, March 2025 | [the form](https://jobs.utah.gov/forms/475.pdf) |
| IRS 1040-ES, 2026 | [the form](https://www.irs.gov/pub/irs-pdf/f1040es.pdf). The test works its worksheet by hand |
| SSA-3373, 2026 | [the form](https://www.ssa.gov/forms/ssa-3373-bk.pdf) |
| SSA-3380, August 2026 | [the form](https://www.ssa.gov/forms/ssa-3380.pdf) |
| SSA-1372, August 2024 | [the form](https://ssa.gov/forms/ssa-1372.pdf) |
| SSA-11 | [SSA's manual for the people who take it](https://secure.ssa.gov/poms.nsf/lnx/0200502115), which lists the questions and not their exact words |
| VA 10-10CG, May 2024 | [the form](https://www.va.gov/vaforms/medical/pdf/VA%20Form%2010-10CG.pdf) |
| CBP 6059B | [the form](https://cbp.gov/sites/default/files/2024-07/cbp_form_6059b_english_0.pdf) |
| New York MV-82, February 2026 | [the form](https://dmv.ny.gov/forms/mv82.pdf) |
| Colorado DR 2746, June 2025 | [the form](https://dmv.colorado.gov/sites/dmv/files/documents/DR2746.pdf) |
| North Carolina NCUI 500, 2013 | [the form](https://des.nc.gov/documents/lep/english/new-initial-intrastate-claim-benefits-english/open) |

America doesn't file tax returns, so the 1040, 1040-ES, 941, 940 and 2290 are tests of the format and no screen offers them.
A fuller 1040 that takes its figures from the IRS's own rules is behind a flag that is off, and ends as a PDF: see [the Fact Graph](fact-graph.md). It isn't counted here.
