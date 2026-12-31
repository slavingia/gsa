# Sources for the sample wallet

Checked December 13, 2026. The examples describe one person’s design concept. No issuer or service has approved the flows. Public marks identify the organizations in the examples.

## Where a mobile license is available

The [AAMVA map](https://www.aamva.org/jurisdiction-data-maps#anchorformdlmap) distinguishes implemented programs from work in progress. In its [map data](https://www.aamva.org/maps/api/mapdata/668D91E2-279B-46FC-8421-D10AB645557E) we counted U.S. states with a public key listed in the Digital Trust Service (1) or an interoperable implementation (2). The links below document the programs. For Louisiana see also the [Office of Motor Vehicles](https://expresslane.la.gov/omv/alerts). This includes existing holders in Utah. Check with each issuer about enrollment, devices and supported uses.

| Mobile license or ID program | Residents in July 2025 |
| --- | ---: |
| [Alaska](https://dmv.alaska.gov/mid/) | 737,270 |
| [Arizona](https://azdot.gov/mvd/mobile-driver-license) | 7,623,818 |
| [Arkansas](https://www.dfa.arkansas.gov/office/driver-services/mobile-id/) | 3,114,791 |
| [California](https://www.dmv.ca.gov/portal/ca-dmv-wallet/) | 39,355,309 |
| [Colorado](https://dmv.colorado.gov/colorado-id-on-your-phone) | 6,012,561 |
| [Connecticut](https://portal.ct.gov/dmv/mobile-id) | 3,688,496 |
| [Delaware](https://dmv.de.gov/mobileID/) | 1,059,952 |
| [Georgia](https://dds.georgia.gov/georgia-licenses-ids-and-permits/ga-digital-id) | 11,302,748 |
| [Hawaii](https://hidot.hawaii.gov/highways/mobile-driver-license/) | 1,432,820 |
| [Illinois](https://www.ilsos.gov/departments/drivers/mobile-id/apple-wallet.html) | 12,719,141 |
| [Iowa](https://iowadot.gov/drivers-licenses-ids/mobile-id) | 3,238,387 |
| [Kentucky](https://drive.ky.gov/Pages/Mobile-ID.aspx) | 4,606,864 |
| [Louisiana](https://lawallet.com/) | 4,618,189 |
| [Maryland](https://mva.maryland.gov/licenses-ids/get-maryland-mobile-id) | 6,265,347 |
| [Mississippi](https://www.driverservicebureau.dps.ms.gov/mobile-id/) | 2,954,160 |
| [Montana](https://mvdmt.gov/mobile-id/) | 1,144,694 |
| [New Mexico](https://www.mvd.newmexico.gov/nm-drivers-licenses-ids/new-mexico-mobile-id/) | 2,125,498 |
| [New York](https://dmv.ny.gov/id-card/mobile-id-mid) | 20,002,427 |
| [North Dakota](https://www.dot.nd.gov/driver/mobile-id-information) | 799,358 |
| [Ohio](https://www.bmv.ohio.gov/dl-mobile-id.aspx) | 11,900,510 |
| [Oklahoma](https://oklahoma.gov/service/popular-services/digitalid.html) | 4,123,288 |
| [Utah](https://dld.utah.gov/utah-mdl/) | 3,538,904 |
| [Virginia](https://www.dmv.virginia.gov/licenses-ids/mobile-id) | 8,880,107 |
| [West Virginia](https://dmv.wv.gov/west-virginia-mobile-id) | 1,766,147 |
| 24 states | 163,010,786 |

[Census Vintage 2025](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv) gives 341,784,857 residents in the 50 states and DC. Sum `POPESTIMATE2025` for `SUMLEV` 040 excluding Puerto Rico. Subtracting the table total leaves 178,774,071, or 52.3%, outside these states. This describes where people of all ages live. It cannot tell us who has a license or a suitable phone, how many enrolled, which wallet they use or who could complete this proposed online check. [Puerto Rico](https://www.idmovil.pr.gov/) also has a program and is outside that population total. A TSA waiver or permission in state law alone did not count as issuance.

[North Carolina](https://www.ncdot.gov/dmv/license-id/nc-mobile-id/Pages/nc-mobile-id.aspx) announces mobile ID for spring 2027. Casey lives in Fayetteville and holds a [regular Class C license](https://www.ncdot.gov/dmv/license-id/driver-licenses/new-drivers/Documents/driver-handbook.pdf) with an older name in the example. The wallet offers the passport in Casey’s current name first. [Utah](https://dld.utah.gov/utah-mdl/) ends its program January 1, 2027. This dated snapshot does not predict availability after either change.

## Coverage: how many Americans can prove who they are digitally

Checked December 30, 2026, by fetching each page, for the coverage table in the README. Shares are of the 341,784,857 residents of the 50 states and DC in [Census Vintage 2025](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv). They are upper bounds, not counts of people who hold an ID or use a path. No issuer publishes how many people use a mobile ID or a passport-derived wallet ID, so the "do use it" column says so.

- **Mobile ID states.** The 24 states and 163,010,786 residents in [Where a mobile license is available](#where-a-mobile-license-is-available), checked December 13: 47.7% of residents, 52.3% outside.
- **By wallet.** [TSA’s participating states and wallets](https://www.tsa.gov/digital-id/participating-states) (no date on the page). Apple Wallet: Arkansas, Arizona, California, Colorado, Georgia, Hawaii, Illinois, Iowa, Maryland, Montana, New Mexico, North Dakota, Ohio, Oklahoma, Virginia and West Virginia, 121,804,524 residents or 35.6%. Google Wallet: Arkansas, Arizona, California, Colorado, Georgia, Iowa, Maryland, Montana, New Mexico, North Dakota and Ohio, 92,883,021 or 27.2%. Samsung Wallet: Arkansas, Arizona, Colorado, Georgia, Iowa, Maryland, North Dakota and West Virginia, 40,123,157 or 11.7%. A state’s own app: Alaska, Arkansas, California, Colorado, Connecticut, Iowa, Kentucky, Louisiana, New York, Utah, Virginia and West Virginia, 99,559,452 or 29.1%. Puerto Rico is listed for Apple and Google Wallet and is outside the population total. TSA’s list is of acceptance at checkpoints, which is not the same as the AAMVA count above. [Samsung’s own page](https://www.samsung.com/us/samsung-wallet/) names only Arizona and Iowa for its mobile driver’s license.
- **Passport-derived wallet IDs.** TSA lists "Digital ID in Apple Wallet", "ID Pass" in Google Wallet and "Samsung ID with CLEAR" in Samsung Wallet, each "(U.S. Passport - domestic travel)". [Apple, November 12, 2025](https://www.apple.com/newsroom/2025/11/apple-introduces-digital-id-a-new-way-to-create-and-present-an-id-in-apple-wallet/): Digital ID is made "using information from their U.S. passport", first in beta at TSA, with apps and websites later. [TSA’s Digital ID page](https://www.tsa.gov/digital-id): "ID pass is available to all U.S. passport holders." [CLEAR](https://www.clearme.com/samsung-id): Samsung ID with CLEAR is made "in Samsung Wallet using a valid U.S. passport" and used at TSA checkpoints and stadiums. [Google’s attributes page](https://developers.google.com/wallet/identity/verify/supported-credential-attributes), last updated December 17, 2026, gives the ID pass’s two document types, `com.google.wallet.idcard.1` and `org.iso.23220.photoid.1`. [Login.gov’s accepted IDs](https://www.login.gov/help/verify-your-identity/accepted-id-type/) take mobile IDs "in select digital wallets, including Google Wallet and Samsung Wallet" and say passports are not yet accepted in person.
- **Passports.** 143,116,633 valid U.S. passports in fiscal year 2024, and 24,515,786 issued that year including 1,741,527 cards, are the State Department’s [Reports and Statistics](https://travel.state.gov/content/travel/en/about-us/reports-and-statistics.html) as quoted by [Wikipedia](https://en.wikipedia.org/wiki/United_States_passport). travel.state.gov refused an automated fetch, so the figure was not read on the State Department’s page. Wikipedia’s infobox gives 183 million for 2025 citing the same page; the article body does not, so the lower figure is used. The count includes passport cards and holders living abroad. The same article says that since August 2007 the department has issued only passports with chips, and that a passport lasts 10 years from age 16 and 5 years under 16.
- **Phones.** [Pew Research Center](https://www.pewresearch.org/internet/fact-sheet/mobile/): 91% of U.S. adults own a smartphone, surveyed January 30 to June 18, 2026. [StatCounter](https://gs.statcounter.com/os-market-share/mobile/united-states-of-america): iOS 56.7% and Android 43.27% of U.S. mobile web traffic in November 2026; that is traffic, not people. No count of Android phones with NFC was found.
- **Licenses and ages.** [FHWA Highway Statistics 2023, table DL-22](https://www.fhwa.dot.gov/policyinformation/statistics/2023/dl22.cfm): 237,655,885 licensed drivers. [Census Vintage 2025 by single year of age](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/national/asrh/nc-est2025-agesex-res.csv): 72,021,348 residents under 18, or 21.1%.
- **Chrome on Android.** [Chrome, October 3, 2025](https://developer.chrome.com/blog/digital-credentials-api-shipped): the Digital Credentials API is "enabled by default from Chrome 141", on Android for the same phone.

### What is invented or assumed

- The "any digital path" estimate treats having a license, having a passport, owning a smartphone and the platform as independent, and applies the adult smartphone share to everyone. None of that is true, and the error could go either way.
- Licensed drivers per resident stands in for the share of a mobile ID state’s residents who hold a license or ID there. It leaves out non-driver IDs.
- The passport chip rows count every valid passport, though cards cannot be read this way and children rarely verify for themselves.

## Identity proofing

- Utah’s [State-Endorsed Digital Identity](https://sedi.utah.gov/what-is-sedi/) (SEDI) program was created by S.B. 275 in 2026 and sits in the Department of Government Operations. Checked December 14, 2026 through search results, because sedi.utah.gov refused an automated fetch: the [FAQ](https://sedi.utah.gov/faq/) is reported to say no state had issued one as of October 2026 and that Utah plans small beta releases in early 2027. The draft [implementation guide](https://sedi.utah.gov/implementation-guide/introduction/) is reported to be format-neutral, to list ISO/IEC 18013-5, W3C Verifiable Credentials, SD-JWT VC and ACDC as candidates, and to require a wallet-agnostic format. Read those pages before relying on any of this. The sign-in imagines a resident who already holds a SEDI credential in a wallet of their choice. The mobile document format, the five fields, the wallet sheet, the absence of a selfie and the IAL2 outcome are our assumptions. Utah has not seen or agreed to it. No SEDI or State of Utah mark is used; the tile reading UT is ours.
- [Utah Driver License Division](https://dld.utah.gov/utah-mdl/) says the mobile driver license program is repealed January 1, 2027 following S.B. 275. [TSA](https://www.tsa.gov/digital-id/participating-states) lists Utah’s GET app through December 31, 2026. The license card in the pocket keeps the look of that program. Its screen says Utah issued it and only Utah can replace or revoke it.
- [ISO/IEC TS 18013-7:2025](https://www.iso.org/standard/91154.html) covers remote presentation. The [IEC catalog](https://webstore.iec.ch/en/publication/107660) also documents the scope of this edition. The sample uses the terminology and mobile document query structure in [OpenID for Verifiable Presentations 1.0, appendix B.2](https://openid.net/specs/openid-4-verifiable-presentations-1_0-final.html#name-iso-mdoc). The same-device handoff is illustrated. The query selects five elements from `org.iso.18013.5.1` and asks to retain only the name and birth date. There is no claim that GET supports this exact profile.
- [COSE signing structure](https://www.rfc-editor.org/rfc/rfc9052#section-4.4) and [Web Crypto](https://www.w3.org/TR/WebCryptoAPI/#ecdsa) underpin the local signature check. The fixture rebuilds the issuer item digests and mobile security object and verifies a test signature in browsers with Web Crypto. This small fixed example does not parse arbitrary credentials, check a certificate path, authenticate a device or perform a face or liveness test.
- [NIST SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a.html), especially §§2.2, 4.2 and table 6, gives a mobile license as an example of evidence that can qualify as SUPERIOR. One qualifying piece can meet the evidence count at IAL2. Real proofing still requires identity resolution, issuer and evidence validation, attribute checks, holder verification, enrollment and safeguards against fraud. The sample assumes a trusted issuer, a device check and a validated contact. It does not establish a real assurance level or measure elapsed time.
- [Login.gov’s December 2025 roadmap, p. 17](https://login.gov/docs/login-gov-roadmap-dec-2025.pdf#page=17) describes a demonstration with NIST’s NCCoE, states and vendors. [Accepted ID types](https://www.login.gov/help/verify-your-identity/accepted-id-type/) now include some mobile licenses or state IDs in digital wallets including Google Wallet and Samsung Wallet, depending on device, state and wallet. We found no confirmation of this Utah-to-Login.gov exchange. [IRS sign-in guidance](https://www.irs.gov/help/creating-an-account-for-irsgov) lists Login.gov and ID.me. The IRS says a person using Login.gov with the IRS for the first time may need to verify again. The particular consent, level, existing account link and one-approval outcome are design assumptions.
- [Login.gov’s identity check](https://www.login.gov/help/verify-your-identity/overview/) currently asks for an SSN and points anyone missing required information to the service they need. [In-person verification](https://www.login.gov/help/verify-your-identity/verify-your-identity-in-person/) for participating services starts online and requires the same physical state ID or license at a participating Post Office. The [IRS limits ITINs to federal tax purposes](https://www.irs.gov/tin/itin/individual-taxpayer-identification-number-itin) for people who need a taxpayer number and aren’t eligible for an SSN. The [IRS directs ITIN holders to ID.me](https://www.irs.gov/help/creating-an-account-for-irsgov) and lists an SSN and a phone or tablet with a camera for verification with Login.gov. The example without an SSN proposes an agency review with separate identity evidence. It assigns no tax identifier. The four alternate paths are short simulations that return to the full sample wallet.

## IRS sign-in and alerts

- The IRS [Publication 6202, pp. 7–8](https://www.irs.gov/pub/irs-pdf/p6202.pdf#page=8) shows the blue Login.gov button, the two-tier navigation and account sections. [Individual Online Account](https://www.irs.gov/payments/online-account-for-individuals) describes the service. We used its [regular](https://www.irs.gov/themes/custom/pup_irs_barrio/fonts/source-sans-pro/fonts/sourcesans3-regular.woff2) and [bold](https://www.irs.gov/themes/custom/pup_irs_barrio/fonts/source-sans-pro/fonts/sourcesans3-bold.woff2) Source Sans 3, with the [font license](../../../expo/assets/fonts/OFL.txt). The IRS style sheet uses #00599c and #002d62. We adapted the page for a phone and one sign-in provider. All account data and the link to the wallet are invented.
- [Login.gov’s buttons](https://developers.login.gov/user-experience/sign-in-sign-out/) recommend “Sign in” or “Sign in with Login.gov” for existing users. The owner chose “Continue with Login.gov” for this concept. The [agency logo guide](https://developers.login.gov/user-experience/agency-logo/) places the partner to the right. The [public site](https://www.login.gov/) uses Public Sans. The choice, consent and return screens are our design. An authenticated device, a validated contact and a prior IRS account link are assumptions. Signing out of one site in this model leaves the device signed in to Login.gov.
- [Google’s unfamiliar activity guide](https://support.google.com/accounts/answer/7305876?hl=en) informed the questions and the invitation to review other activity. The confirmation arrives *after* access in this design. It is a local banner. No notification service, device detection, location lookup, shared cookie or real IRS session is involved. The account state changes immediately in memory and resets on reload. A real service would need a trusted session, risk assessment, recovery and a way for the agency to revoke access promptly.

## A California license in the wallet

Checked December 30, 2026. Maya’s license is a sample. The path is the one a website uses to ask a phone’s wallet for a mobile license, and the sample wallet answers it.

- **Where a California license is held.** The DMV’s [questions and answers](https://www.dmv.ca.gov/portal/ca-dmv-wallet/mdl-faqs/) name the CA DMV Wallet app, Apple Wallet, Google Wallet and Samsung Wallet (a stored copy from November 21, 2026 was read). TSA’s list, used for the wallet counts above, does not show Samsung for California, so those counts were left alone.
- **How many can hold one.** The DMV’s [wallet page](https://www.dmv.ca.gov/portal/ca-dmv-wallet/) calls it a pilot limited to 60% of the state’s licensed drivers. No enrollment figure was found on a page that could be read, so none is used.
- **It does not replace the card.** The same questions and answers say to carry the physical license.
- **What the state learns.** They say neither California nor Apple can see when or where an ID in Apple Wallet is presented. That a check of the signature needs no call to the DMV is how ISO/IEC 18013-5 works: the reader holds the state’s root certificate. “California isn’t told where or when you use this” rests on both.
- **The root certificate.** The DMV links its ISO 18013-5 root from [its page for technology developers](https://www.dmv.ca.gov/portal/ca-dmv-wallet/mdl-for-technology-developers/), with a separate root for test credentials. `expo/src/mdoc/iaca.ts` records the production root’s address and fingerprint as read on December 14, 2026. It was not downloaded again for this change.
- **Reading one for real.** [OpenCred](https://github.com/stateofca/opencred), the state’s open-source verifier, checks `mso_mdoc` licenses against configured root certificates, which is the check made here.

### What is invented or assumed

- Maya, the address, the license number and the signing keys. The license face is our own drawing: gold hills and the state’s name. The DMV’s design, bear and seal are not copied.
- That the DMV’s mobile license would be enough evidence for Login with America. The California DMV, GSA and Login.gov have not reviewed or agreed to this.
- No real California license has been read by this app. Apple Wallet and Google Wallet answer only requests signed with a certificate they issued, and this project has none.

## At the airport

- [TSA’s Digital ID overview](https://www.tsa.gov/digital-id) and [participating states and eligible wallets](https://www.tsa.gov/digital-id/participating-states) distinguish acceptance at select checkpoints from issuance. The list includes Utah’s GET app through December 31, 2026 and notes a May 4, 2027 end date for West Virginia. The [REAL ID waiver list](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls) answers a different question. Carry acceptable physical ID. TSA would need to accept a Login.gov attestation. The three fields, one-minute lifetime and no-retention reader are choices for the proposed demonstration, not a TSA data policy. QR and tap both run locally, with no scanning or NFC.
- [CBP’s Mobile Passport Control page](https://www.cbp.gov/travel/us-citizens/mobile-passport-control) lists Salt Lake City and Charlotte. It describes eligible travelers submitting travel details, declarations and a self-photo up to four hours before landing. See also [CBP’s help article](https://www.help.cbp.gov/s/article/Article-1366?language=en_US). At the airport travelers still bring the passport and complete inspection with a CBP officer and confirmation photo. The sample shows one purchase and illustrates the wallet matching the passport photo before a traveler approves one simulated submission two hours before arrival. It cannot file a declaration, produce a travel document or grant admission.
- [Global Entry Mobile](https://www.help.cbp.gov/s/article/Article-1895) serves eligible trusted travelers. [CBP Home](https://www.help.cbp.gov/s/article/Article-1911?language=en_US) includes departure services. The prototype uses Mobile Passport Control for context. It does not replace those apps or imply that CBP accepts a Login.gov wallet.

## A Medicaid review in Utah

Checked December 13, 2026. Utah has not seen or agreed to any of this. Neither have CMS, the IRS or Login.gov. The flow is a proposal drawn with Utah’s real names for things so that people who run the program can react to it.

- The [Utah Department of Workforce Services](https://jobs.utah.gov/assistance/index.html) (DWS) decides eligibility for Medicaid, CHIP and SNAP. The [Department of Health and Human Services](https://medicaid.utah.gov/) runs the Medicaid program. People manage a case in [myCase](https://jobs.utah.gov/mycase/).
- Utah calls a renewal a review. The words on the screens come from the DWS handout [The Review Process](https://jobs.utah.gov/customereducation/services/reviewprocess.pdf), also published by [Utah Medicaid](https://medicaid-documents.dhhs.utah.gov/Documents/pdfs/ESD_Customer_ReviewProcess%20-Eng.pdf): “in your assigned review month, DWS will attempt to complete your review without you”, the review form, the Review Complete Notice, a notice that lists the verification required and its due date, and the advice to call before the due date for help or more time. The handout says SNAP is reviewed every six months for most people, needs a completed review form and needs an interview every 12 months.
- The phone numbers, fax numbers, mailing address and Employment Center hours on the “other ways” screen are the ones in that handout. They are real and are shown so the screen reads as it would. The prototype does not call, send or link to any of them.
- The [H.R. 1 toolkit](https://medicaid-documents.dhhs.utah.gov/Documents/pdfs/FINAL_%20H.R.%201%20Eligibility%20reviews%20every%206%20months%20toolkit.pdf) says adults in Adult Expansion and Targeted Adult Medicaid move to a review every six months from January 1, 2027. The example covers two children, who keep a 12-month schedule, so the story does not depend on how that change is carried out.
- [KFF, September 18, 2024](https://www.kff.org/medicaid/issue-brief/an-examination-of-medicaid-renewal-outcomes-and-enrollment-changes-at-the-end-of-the-unwinding): over 25 million people were disenrolled during the unwinding of continuous enrollment, and 69% of them “were terminated for paperwork or procedural reasons”. This is the only figure the write-up cites.

### What is invented or assumed

- Jordan’s case, the masked case number, the review month, every date, the pay amount and the Snowbasin Resort wages are invented. The IRS in Ogden and Snowbasin Resort are real Utah employers used as plausible names. Neither has any connection to this. No real person’s data appears.
- We did not confirm the format of a DWS case number, so the card shows only a masked ending.
- We did not confirm which source could give DWS a current pay period and amount. Federal wages are not ordinarily in a state’s quarterly unemployment insurance wage file, and IRS data is annual. The screen names the IRS and Utah wage records as the two kinds of source and lets the second one answer that it has nothing else, or that it lists another employer.
- Whether a parent with this income qualifies, what the income limit is, and how the household is counted are not computed. The household of four follows the Family card and the spouse on the tax return already in the sample data.
- Keeping coverage open through January 31 while one item is checked, the January 15 due date, the single follow-up question, the one-time consent and the reuse of the same facts for SNAP are design proposals. Utah’s real verification deadlines and SNAP interview rules would govern.
- A real consent would need a legal basis for each lookup, a record the state can rely on, an appeal path and a way to act for someone who cannot use a phone.

## Finding benefits by life event

Checked December 17, 2026. USA.gov, the agencies named and Login.gov have not seen or agreed to any of this.

- [10x, April 1, 2023](https://10x.gsa.gov/news/bears/): the Benefits Eligibility Awareness Resource Service (BEARS) put benefits from many agencies into one experience that starts with the question "What have you experienced in your life?", asks each question once and returns a list of benefits a person is most likely eligible for. It "graduated Phase 4 in 2024 and now is a fully operational product at USA.gov". The live tool is the [USA.gov benefit finder](https://www.usa.gov/benefit-finder).
- The three life events, 66 benefits, 33 questions, eligibility rules, summaries and agency links in the app are copied from [GSA-TTS/usagov-benefits-eligibility](https://github.com/GSA-TTS/usagov-benefits-eligibility) at commit `1b2bc293871d1cc2d4675ec7c771a4c02b0ea323` (last pushed April 2024), a work of the U.S. government dedicated to the public domain under CC0. `expo/scripts/make_benefits.py` reads them from a clone. That repository holds five more life events with no page of their own; they are left out.
- One spelling is made consistent: the answer "a member of the National Guard Reserves" and the rule value "a member of the National Guard or Reserves" are treated as the same answer. Nothing else is changed.
- The rules are from 2024 and a benefit may have changed since (the COVID-19 funeral assistance in the list, for one). The live site is the current source.

### What is invented or assumed

- That a wallet could answer some of these questions from what it holds. Here a U.S. passport answers citizenship, a veteran ID or a CAC answers service, a marriage record answers marital status and the verified identity answers date of birth. No agency has agreed to accept such an answer, and the finder sends none of them anywhere.
- The dates of a death and a funeral are offered as periods instead of typed dates. Each period stands for one day inside it.
- The three groups on the results screen, and the words "may be eligible", "answer more to find out" and "probably not", are this prototype's. The site sorts by how many criteria match and greys out a benefit an answer rules out.

## A marriage shown at a tow yard

Checked December 14, 2026. Utah, the Utah County Clerk and the towing industry have not seen or agreed to any of this.

- The Utah DMV’s [Retrieving Impounded Vehicles](https://dmv.utah.gov/?p=483) page says an impounded vehicle may be released to the registered owner with valid ID, or to a representative with a statement signed by the owner. It gives a spouse no standing. Read through search results; the page was not opened directly.
- Utah’s [Office of Vital Records](https://vitalrecords.utah.gov/?p=4000) sends people to the county clerk where the license was issued for a certified copy of a marriage record, and holds only some years itself.
- The Utah County Clerk describes [digital certified copies](https://www.utahcounty.gov/Dept/Clerk/Marriage/digitalvspapercertcopy.html) of a marriage certificate, sealed with a cryptographic hash that a verification page checks. That is a whole document. We found no state or county that issues a marriage credential a wallet can present one fact from.

### What is invented or assumed

- The marriage credential, its fields, its `org.example.marriage.1` namespace, selective disclosure from it and a yard reader that accepts it are proposals. The mobile document structure is reused from the license example only to have something to sign and check.
- Releasing a vehicle to a spouse on this proof would need a change to Utah’s rule or the owner’s authorization as well. The write-up says so.
- Jordan and Alex Rivera, the 2014 wedding in Provo, the masked record number, Cinderwash Tow Yard, the 2019 Subaru Outback and plate F48 2RT are invented. Subaru is a real make used as a plausible car.
- `expo/src/proof/marriage.json` holds a fictional record signed with a throwaway test key. `node scripts/sign-marriage.mjs` renews it. The private key is never written.

## A scholarship at a city recreation center

Checked December 29, 2026. A card good for 30 days, the tax year and asking only the family-of-four line are Sahil Lavingia’s design choices. Ogden City has not seen this or agreed to it. The artwork uses the existing statement shape and IRS mark. An earlier version used an invented pool.

- Ogden City’s [2026 Fee Reduction and Scholarship Application](https://www.ogdencity.gov/DocumentCenter/View/39667) for the Marshall White Center: “your Annual Gross Income (AGI) must not exceed the value for your family size.” For a family of four that is $46,771 for 10% off, $40,670 for 25%, $36,973 for 30% and $32,150 for 50%. It runs July to June and is applied for again each July. The applicant must live within the city. One income document is needed, and the most recent tax return is one of those accepted. Help with program registration is for people under 18. Swim lessons use a different form.
- What the answer does not cover: that the person lives in Ogden, how many people are in the family, and which discount applies. The form’s “annual gross income” is read here as the adjusted gross income on the return. The form does not say which line it means.
- The [city’s page](https://www.ogdencity.gov/3225/Financial-Assistance) says where to send it.
- Lenders can request transcripts with permission through [IVES](https://www.irs.gov/individuals/income-verification-express-service). [Form 4506-C](https://www.irs.gov/pub/irs-pdf/f4506c.pdf) identifies the participant, the client, the transcript and the periods. This example does not use that service.
- [26 USC § 6103](https://www.law.cornell.edu/uscode/text/26/6103) addresses access by the taxpayer in subsection (e) and disclosure to a designee in (c). [The regulation](https://www.law.cornell.edu/cfr/text/26/301.6103%28c%29-1) describes a separate, reproducible authorization, its contents, signature and date. The general 120-day receipt deadline concerns that authorization. It does not set a card lifetime.
- [Taxpayer First Act § 2202](https://www.irs.gov/newsroom/taxpayer-first-act-provisions) limits a designee’s use to the agreed purpose and restricts onward disclosure. The two decisions in the [demonstration](../../../expo/INCOME.md) illustrate an intent to respect those limits. Who receives the information, who signs, what constitutes permission, and whether to disclose joint status all need review.

## Programs checked from collected proofs

Checked December 19, 2026, by reading the pages linked here. The catalog of facts follows [issue #62](https://github.com/slavingia/gsa/issues/62). None of those facts was checked against an agency’s own documentation, no agency has agreed to issue any of them, and no program office has agreed to accept a code. Rosa Delgado and the offices’ counters are invented. The programs are real.

**Read on the page**

- [HHS poverty guidelines](https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines): the page shows 2026 figures, $15,960 for one person in the 48 contiguous states and D.C. The app adds $5,680 a person. The page states that increment only for households above eight people, so the figures for two to eight are computed, not copied.
- [Lifeline](https://www.usac.org/lifeline/consumer-eligibility/): “gross household income at or below 135% of the Federal Poverty Guidelines”, or participation in a listed program. Supplemental Security Income is listed.
- [National parks passes](https://www.nps.gov/planyourvisit/passes.htm): the Senior Pass is for U.S. citizens and permanent residents 62 and older. The Access Pass is for U.S. citizens and residents with a permanent disability.
- [USCIS Form I-912](https://www.uscis.gov/i-912): a fee waiver can rest on receipt of a means-tested benefit.

**Not confirmed. Treat as assumed.**

- Rosa’s SNAP example. The [eligibility page](https://www.fna.usda.gov/snap/recipient/eligibility), read December 29, 2026, sets gross monthly income at 130% of poverty, and says a household with an elderly or disabled person only has to meet the net income limit. Rosa is 67, so the gross test shown is not one she has to pass, and the screen says so.
- The fee waiver’s 150% income line, and SSI as a means-tested benefit. USCIS’s [tips for Form I-912](https://uscis.gov/forms/tips-filing-form-i-912-request-fee-waiver) state both, but the page is archived and marked out of date. The current policy manual page could not be opened.
- An SSI or SSDI award as accepted proof for the Access Pass. The parks page read here does not list documents.
- Utah’s veteran property tax exemption starting at a 10% rating. The [state tax page](https://propertytax.utah.gov/tax-relief/veterans-exemption/) refused the request.

**Invented or assumed in the design**

- Adjusted gross income on one 2025 return stands in for current household income. Every income program above looks at current income, usually monthly, and counts a household differently from a tax return. The app says so on each program and calls the result “Looks met”, never “eligible”.
- The number of people on a return stands in for household size.
- That an agency would sign a yes-or-no fact for a wallet, the terms shown (three months for SSA, one month for DoD, one year for VA), and the codes, link and checker page.
- Citizenship or residency, which both parks passes require, is not checked.

## A poster link and agency apps

**Invented or assumed**

- The program is real. The [Medicare Savings Program](https://www.medicare.gov/basics/costs/help/medicare-savings-programs) is run by states, and its Qualifying Individual part pays the Part B premium. Its limit is [135% of the poverty guideline plus $20 a month](https://secure.ssa.gov/poms.NSF/LNX/0600815023), with resource limits some states have dropped. The prototype proves last year’s adjusted gross income under 135% and retirement benefits. It does not check Medicare enrollment, resources or this month’s income. The county office on the poster is a sample.
- That the IRS, VA or SSA has an app that would answer another app, sign facts. The IRS, VA and SSA screens are stand-ins.
- That an office would print such a code. The link is not signed because no registry of office keys exists.

## Unlimited shows and attested dates

- BBS signatures: [draft-irtf-cfrg-bbs-signatures](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bbs-signatures/). The code follows its structure and is not interoperable with it. The two-point, two-scalar presentation follows Tessaro and Zhu, [Revisiting BBS Signatures](https://eprint.iacr.org/2023/275). Neither was re-read while writing this; the construction was written from memory of them and has had no review.
- Range proofs: Bünz and others, [Bulletproofs](https://eprint.iacr.org/2017/1066), moved to BLS12-381 G1.
- Curve arithmetic and pairings: `@noble/curves`, the version already pinned in `expo/package.json`.
- The freshness windows in `FRESH` (`expo/src/verifier/facts.ts`) are invented for the demonstration: 30 to 35 days for a monthly status, 90 for a rating or an enrollment, none for a fact about the past. No agency set them and none was checked against an agency’s rules.
- That BLS12-381 and BBS are outside FIPS 186-5’s approved curves and signatures is stated from general knowledge, not from a page fetched for this change.
- Timings were taken in headless Chromium on a laptop, plain and with the processor throttled four times. No phone was timed. A version 40 QR code was decoded from rendered pixels only, never by a phone camera.

## A sealed income amount

Checked December 18, 2026. The program is the same scholarship as above. Eight seals at a time, a 30-day life, a list of one question and a 32-bit range are Sahil Lavingia’s design choices. No agency has approved this concept, and Login.gov has not agreed to sign anything. The IRS screen in the prototype is a drawing of what the IRS app could show. It is not the IRS app.

- The proof is the range proof in [Bulletproofs: Short Proofs for Confidential Transactions and More](https://eprint.iacr.org/2017/1066) by Bünz, Bootle, Boneh, Poelstra, Wuille and Maxwell (IEEE S&P 2018). The current version of that paper corrects how challenges are derived. The transcript here hashes the commitment, the question and the signed seal before the first challenge for the same reason.
- The code’s text uses [RFC 9285, The Base45 Data Encoding](https://www.rfc-editor.org/rfc/rfc9285) (August 2022), which exists so that bytes fit a QR code’s alphanumeric mode.
- The implementation was written for this concept and has not been reviewed by anyone. It is not constant time. [The notes](../../../expo/SEALED.md#boundaries) list what a real build needs first.

### Facts from other agencies

Added December 19, 2026. The same seal carries four more facts: Social Security earnings for a year, a VA combined disability rating, Medicare Part B enrollment and Utah Medicaid coverage. Since December 29, 2026 each question is a real program’s. None has been asked, and each checks more than the one answer:

- **Earnings of $52,400 or less.** The [HOME program’s 2026 limits](https://www.nchfa.com/sites/default/files/2026-06/2026HOMEIncomeLimits.pdf) for the Fayetteville, NC area, effective June 1, 2026: the low-income (80%) limit for two people. An owner [re-examines each tenant’s income](https://www.law.cornell.edu/cfr/text/24/92.252), and a tenant over the low-income limit pays a different rent. The review counts [everyone’s income in the household, projected forward](https://www.law.cornell.edu/cfr/text/24/92.203). One person’s earnings for last year are only part of it, and a new tenant faces lower limits.
- **A VA rating of 10% or more.** Utah’s property tax exemption for a veteran with a disability, [Publication 36](https://files.tax.utah.gov/tax/forms/pubs/pub-36.pdf). The county decides and asks for more.
- **Enrolled in Part B.** Medicare: “[Generally, you must have Original Medicare — Part A and Part B — to buy a Medigap policy.](https://www.medicare.gov/health-drug-plans/medigap/basics/how-medigap-works)” Part A is not checked.
- **Covered by Utah Medicaid.** Medicaid is one of the programs that [qualifies a household for Lifeline](https://www.usac.org/lifeline/consumer-eligibility/). One discount per household is not checked.

SSA, the VA, CMS and Utah’s Department of Workforce Services have not been asked, and none has an app that does this. Which law governs each agency’s release of the fact, even to the person’s own phone, has not been checked by anyone.

### What is invented or assumed

- That an agency’s app may seal a figure it already shows a person, and that Login.gov would sign a seal it cannot open. Neither has been asked.
- That the amount in a seal is true. Login.gov vouches that a listed, attested app made the seal for a verified person. It does not see the figure.
- That showing one answer from your own phone fits the confidentiality rules above. Nobody with authority has said so.
- That a camera reads a code of 101 squares a side from a phone’s screen at a desk. It was read here by a browser from a still picture only.

## A claimed Trump Account added to Login.gov

Checked December 23, 2026 through search results only. Treasury’s site, trumpaccounts.gov, its bulletins, the app stores, Robinhood’s site and the White House site could not be opened where this was written, so nothing below was read on the page itself. Read the linked pages before relying on any of it. Treasury, the IRS, BNY, Robinhood, GSA and Login.gov have not seen or agreed to any of this.

- Treasury announced the app on May 28, 2026 in [Treasury Announces the Launch of the Trump Accounts App and Next Steps for Trump Accounts](https://content.govdelivery.com/accounts/USTREAS/bulletins/4193807), and the full launch on July 4, 2026 in [U.S. Treasury Announces The Official Launch Of Trump Accounts And Full Scope Of The App](https://content.govdelivery.com/accounts/USTREAS/bulletins/41f03b7). Coverage of the first says a parent or guardian activates a child’s account by verifying their own identity, confirming their relationship to the child, reviewing the child’s information and accepting the terms.
- [Robinhood says](https://robinhood.com/us/en/newsroom/robinhood-tapped-as-brokerage-for-trump-accounts-together-with-bny/) Treasury chose it as the brokerage, together with BNY, on April 6, 2026. Its [Trump Accounts privacy statement](https://robinhood.com/us/en/support/articles/privacy-statement/) is reported to list selfies, photographs, videos and government-issued identification documents among the identity data it collects.
- Guides written for parents, such as [this accounting firm’s December 2026 answers](https://www.cohenco.com/knowledge-center/insights/december-2026/trump-account-faqs-eligibility-contributions-and-how-to-claim), describe the identity step as photos of the front and back of a government ID and a selfie. These are secondhand. We found no Treasury page that describes the step.
- We found no source that states an assurance level for that check, says it was assessed against NIST SP 800-63A, calls it IAL2, names every vendor behind it, or describes any exchange between Trump Accounts and Login.gov. That the check would stand as IAL2 is Sahil Lavingia’s premise for this concept. An assessment would have to confirm it before Login.gov could rely on it.
- GSA [announced on October 9, 2024](https://www.gsa.gov/about-gsa/newsroom/news-releases/gsas-logingov-announces-certification-of-ial2-10092024) that Login.gov’s verified offering had been independently certified at IAL2. It matches a live selfie to a photo ID.
- OMB memorandum [M-26-18](https://www.whitehouse.gov/wp-content/uploads/2026/08/M-26-18-Scaling-Use-of-Login.gov-to-Deliver-a-Universal-Sign-on-for-Public-Services_3e1851.pdf), “Scaling Use of Login.gov to Deliver a Universal Sign-on for Public Services” (August 2026), is reported by [Federal News Network](https://federalnewsnetwork.com/technology-main/2026/08/omb-lays-out-two-year-move-to-single-sign-on-using-login-gov/) and [Nextgov](https://www.nextgov.com/digital-government/2026/08/white-house-mandates-agencies-use-logingov-public-facing-websites/415741/) to give agencies two years to put Login.gov on most public sites that need a sign-in, with exceptions and without barring other providers. The reports differ on some dates. The memo is the authority.
- The four agencies on the result screen have pages that list Login.gov as a way to sign in: [the IRS](https://www.irs.gov/help/creating-an-account-for-irsgov), [Social Security](https://www.ssa.gov/myaccount/), [VA](https://www.va.gov/resources/creating-an-account-for-vagov/) and [State’s MyTravelGov](https://travel.state.gov/content/travel/en/about-us/mytravelgov.html), which online passport renewal uses. Each service decides what it asks of a verified account. The IRS says a person using Login.gov with it for the first time may need to verify again.

### What is invented or assumed

- The button in the Trump Accounts app, the hand-off, Login.gov’s offer to accept another agency’s ID check, the one-time statement, its eight fields and its `org.example.proofing.1` namespace are proposals. The mobile document structure is reused from the license example only to have something to sign and check.
- Treasury signs the statement in this design because the program and the app are Treasury’s. Reports say the brokerage runs the ID check, so Treasury would be signing for a contractor’s work. Who signs, and who answers for a wrong check, are open.
- The statement carries no photo, selfie, Social Security number, account number or balance. Whether Login.gov could accept a check without the evidence behind it is a question for its assessors and for NIST SP 800-63-4. We did not find guidance that settles it.
- The stand-in for the Trump Accounts app is our own layout. When this section was written the app had not been seen. On December 28, 2026 the screenshots on its App Store listing were looked at, and the stand-in now follows the app’s look; see [How America looks](#how-america-looks). No picture or screen was copied from it. The mark is the Trump Accounts icon already listed under the marks.
- Jordan and Mia Rivera, the claimed account and the $1,000 seed line are sample data. The seed line was already on the Family card.
- `expo/src/proof/vouch.json` holds a fictional statement signed with a throwaway test key. `node scripts/sign-vouch.mjs` renews it. The private key is never written. The check shows that a statement was signed, is in date and was not altered. It does not show that anyone’s ID was checked.
- The signed-in IRS page after the result reuses the existing sign-in. No IRS session, account or record is real.

## A return filed in your name

Checked December 24, 2026 through search results only. irs.gov, taxpayeradvocate.irs.gov and tigta.gov could not be opened where this was written, so the words below come from search extracts, not from the pages. Read the linked pages before relying on any of it. The IRS and Login.gov have not seen or agreed to any of this.

- The IRS’s [questions and answers about the IP PIN](https://www.irs.gov/identity-theft-fraud-scams/frequently-asked-questions-about-the-identity-protection-personal-identification-number-ip-pin): a six-digit number, valid for one calendar year, with a new one made each year. An incorrect or missing one gets an e-filed return rejected.
- The IRS on [letters about suspected identity theft](https://www.irs.gov/newsroom/the-irs-alerts-taxpayers-of-suspected-identity-theft-by-letter) and [the CP5071 series](https://www.irs.gov/individuals/understanding-your-cp5071-series-notice): it does not process a suspicious return until the person responds to the letter, and they are asked to say whether they filed it.
- [Form 14039](https://www.irs.gov/newsroom/when-to-file-an-identity-theft-affidavit), the Identity Theft Affidavit, is how a person reports it in some cases and is not needed in others. Whether a no from a phone could stand in for it is an open question.
- Figures for how many people have a PIN, how many victim cases are open and how many held returns were real were found only in search extracts and are left out.

### What is invented or assumed

- That the IRS would tell Login.gov a return arrived, hold every return until the person answers, and take a yes or a no from a phone. No such exchange is known. Holding returns for seven days, and the letter after that, are this prototype’s choices.
- That a no opens an identity theft case with no form, and the case number.
- That a yes from the phone could take the place of the IP PIN for someone who has the app. The IP PIN stays for everyone else.
- That each spouse on a joint return would be asked on their own phone, and that one no would stop it.
- The comparisons with the wallet: the apps a person shares records with, the accounts it holds and a marriage record. A mismatch is a reason to look, not proof of fraud.
- Both returns, their amounts, the prepaid card and “Quillfen Tax Online”. A search on December 24, 2026 found no company by that name.
- The four screens in the style of the IRS app come from a separate stand-in, not from the IRS app or its code. Their look follows the seven pictures on [its App Store page](https://apps.apple.com/us/app/irs/id414113282), opened December 24, 2026. Those pictures show no question like this one. That the IRS would compare a new return with last year’s software, account and filing status in the app is this concept’s assumption.
- Not covered: a false figure on a return the person did file, someone who has taken over the person’s Login.gov account, and someone at home who can unlock the phone.

## Login, America and the IRS on one phone

- **VA Form 10-10EZ**, [Application for Health Benefits](https://www.va.gov/find-forms/about-form-10-10ez/), is a real form. The prototype shows a few of its fields. Which office could fill in which field, and VA answering in America, are assumptions.
- **Assumed.** An app called America does not exist here outside this concept, and nobody at GSA was asked. That the IRS would answer America or send it notices is a proposal. An earlier version also had a person claim a refund in America and choose the account it went to. That part was removed on 2026-12-29 as not realistic: a refund is the IRS’s to pay, to the account on the return. Login passing America a verified name, birth date and identifier follows what Login.gov can already share with an agency’s service.

## An unemployment claim, then the VA and the IRS

Read December 29, 2026.

- Utah’s [unemployment FAQ](https://jobs.utah.gov/ui/FAQ.html) says identity is verified through Login.gov, from the To Do List in My Unemployment, for a new or reopened claim, even for someone who already has a Login.gov account, and that benefits cannot be paid until it is done. It does not say a weekly claim needs it. The page gives no counts or costs, and we looked for none to print.
- [What filing needs](https://jobs.utah.gov/ui/home/initialclaims) and the [claimant guide](https://jobs.utah.gov/ui/jobseeker/ClaimantGuide.pdf) give the other two lines on the To Do list: register for work within 10 working days, and file each week.
- [Utah Code 63A-20](https://le.utah.gov/xcode/Title63A/Chapter20/C63A-20_2026050620260506.pdf) sets up the State-Endorsed Digital Identity: it is voluntary, shows only what is needed, and the state may not track where it is presented. In this story the state is the one asking, so it does learn of that one use, and the screen says so.
- [Utah Publication 36](https://files.tax.utah.gov/tax/forms/pubs/pub-36.pdf) and [Utah Code 59-2a](https://le.utah.gov/xcode/Title59/Chapter2A/C59-2a_2026010120250507.pdf) have the property tax relief: an exemption for a veteran with a disability rated 10% or more, and a low-income abatement for 2025 household income less than $44,221, for someone old enough or with a disability or extreme hardship. The county decides, generally on applications by September 1.
- [Salt Lake County’s veteran exemption](https://www.saltlakecounty.gov/treasurer/tax-relief/veteran/) is a real county benefit that asks for a letter showing a VA rating. It is why a county asks for one here.
- The VA stand-in’s flat blue icon and navy header follow [the VA app’s App Store page](https://apps.apple.com/us/app/va-health-and-benefits/id1559609596). The letters are set in Source Sans Bold and are not the VA’s lettering, and no screen of theirs is copied. The seal is the one listed below. Utah’s icon is the DWS site icon listed below.

### What is invented or assumed

- That Utah would take its own digital identity for a claim, or take it through America. No credential had been issued when this was written and no format is chosen. The proof here is this prototype’s own.
- That a county would accept such a code, or take both kinds of relief from one. The income shown is one return’s adjusted gross income, not the household income Utah counts.
- That the VA or the IRS would answer America, or sign facts this way. The rating and the income are the sample person’s.
- Whether the state has revoked an identity is not checked.
- The outage drill on the claim page: the backup form, its receipt, the sign-in when the system returns and the question about a bank account (a sample, “•••• 0148”). Utah has no such form that we found, and Utah officials [said its unemployment system was not among those hit](https://www.ksl.com/article/51651174/utah-not-among-states-where-unemployment-systems-were-hacked-officials-say). Its questions are three of the things [Utah’s FAQ](https://jobs.utah.gov/ui/FAQ.html) says a claim needs. The FAQ says claims must be filed online and does not say what to do when the site is down (read December 31, 2026). [Utah’s rule on new claims](https://www.law.cornell.edu/regulations/utah/Utah-Admin-Code-R994-403-101a) has the effective date. The other sources are in [the design](../../../docs/continuity/README.md).
- The weekly claim inside America and the claims desk. The questions follow [Utah’s Claimant Guide](https://jobs.utah.gov/ui/jobseeker/ClaimantGuide.pdf), and [Utah’s rule on weekly claims](https://www.law.cornell.edu/regulations/utah/Utah-Admin-Code-R994-403-105a) has the week and the time to file (read December 31, 2026). That a state would host a form this way, the desk, its two other claims, the question about the pay, the pay amounts and the keys are ours. What is real is in [the design](../../../docs/hosted-forms/README.md).
- Nobody at Utah, the VA, the IRS or GSA has reviewed or agreed to any of this.

## A Medicaid application with a passport

Read December 29, 2026.

- [DHS’s SAVE notice, October 31, 2025](https://www.govinfo.gov/content/pkg/FR-2025-10-31/html/2025-19735.htm): a search takes a name, a birth date and one number, and an unexpired foreign passport number is one of them.
- [NIST SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a/evidence) lists international e-passports as superior evidence.
- Utah takes applications [online, at an office, by mail and by fax](https://medicaid.utah.gov/apply), and its [emergency Medicaid](https://medicaid.utah.gov/emergency-medicaid) needs neither citizenship nor a Social Security number.
- [CMS on the limits from October 1, 2026](https://www.cms.gov/newsroom/press-releases/cms-issues-guidance-implement-new-limits-federal-medicaid-chip-funding-certain-noncitizens): federal funding covers fewer groups, and emergency care is unchanged.

### What is invented or assumed

- That Utah would take an identity this way, and the application page itself. The Workforce Services mark is the one listed below.
- Ana, the passport and the I-94 number are samples. Her other sample records are in New York and New Jersey, and this start does not explain a move.
- The USCIS check on the Utah page is acted. It says only that USCIS answered, and no status is shown or stored.
- The check at an office. Utah's page says a person [can apply at any Department of Workforce Services office](https://medicaid.utah.gov/apply) (read December 31, 2026). It says nothing of an employee reading a passport's chip there: that, the employee's phone and its code are invented. The code leads nowhere, the camera and the face check are acted, the chip is the sample chip and the photo is a drawing.
- That an employee's look can stand in for a selfie. It follows the design in the in-person verification pull request, which cites NIST SP 800-63A-4, section 4.2.6.1. That section was not read again for this. That design also asks the person for a Social Security number, a phone number and an address. Ana has no Social Security number, so this story leaves that step out, and how the real service would handle it is an open question.
- Nobody at Utah, USCIS, CMS or GSA has reviewed or agreed to any of this.

## A sign-in on a computer, approved on the phone

Read December 28, 2026. NIST’s pages were opened, and the sentences quoted here were copied from them. Login.gov’s help pages were read as text through a fetch tool. Login.gov, GSA, the IRS and NIST have not seen or agreed to any of this.

- **What Login.gov offers today.** [Authentication methods](https://www.login.gov/help/get-started/authentication-methods/): face or touch unlock, an authentication application, a security key, a text message or phone call, backup codes, and a PIV or CAC for federal employees and the military. It has no app of its own and sends no push notification.
- **Approving on a phone.** NIST SP 800-63B-4, [section 3.1.3](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#out-of-band), calls it out-of-band authentication and says “Out-of-band authentication is not phishing-resistant.” Its note on approving after a comparison: “This method is no longer considered acceptable”, and “Presenting the claimant with a list of secrets to compare is not sufficient to meet this requirement”. The secret has to be transferred between the two channels, typed or with “a barcode or quick response (QR) code”. An authentication is invalid “unless completed within 10 minutes” and a secret is accepted “as valid only once”. A verifier that sends push notifications “SHOULD implement a reasonable limit on the rate or total number of push notifications that will be sent since the last successful authentication.”
- **No password.** [Section 3.1.3.4](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#mfooba): a multi-factor out-of-band authenticator asks for a password or a biometric before each use. [Section 2.2.1](https://pages.nist.gov/800-63-4/sp800-63b/aal/#aal2types) lists it among the authenticators that may be used alone at AAL2. That is the basis for the page asking for no password.
- **A passkey beside it.** [Section 2.2.2](https://pages.nist.gov/800-63-4/sp800-63b/aal/#aal2req): “Verifiers SHALL offer at least one phishing-resistant authentication option at AAL2”.
- **A passkey used from a phone.** Google’s [passkey use cases](https://developers.google.com/identity/passkeys/use-cases), read through a fetch tool: a person can sign in on another device by scanning a QR code with a phone, only when the phone is near that device, and the two confirm they are near each other using Bluetooth. That is the gesture this borrows. This design has no such check, which is one reason it is not a passkey.
- **The code.** Drawn with [`qr`](https://github.com/paulmillr/qr) by Paul Miller, under the MIT or Apache 2.0 license, whose one file is copied into `prototype/qr.js` with its notice. Read with [`jsQR`](https://github.com/cozmo/jsQR), under Apache 2.0, which the scanner already used.

### What is invented or assumed

- That Login.gov would have an app, enrol a key from a person’s phone and send it a request. None of that exists. How a phone is enrolled and what happens when it is lost are not designed here.
- That Login.gov’s page would remember an account in a browser and ask for no password. Login.gov asks for an email address and a password today.
- That this design meets the text above. It is one reading, and nobody who assesses a service against these guidelines has looked at it.
- The limits: three alerts for a request, five since the last sign-in, three wrong codes. The guidelines ask for limits and name no numbers.
- The words of the alert and of the request, “Safari on a Mac”, and “Near Ogden, UT”, which is the sample person’s town. A real service would work a place out from the browser’s address, and would sometimes be wrong.
- The IRS page and Login.gov’s page on the computer are stand-ins drawn for this, with the marks listed below. The balance is invented.
- The earlier design, three numbers to choose from on the phone, is the kind of list the note above rules out. [Its page](../../../docs/idp-api/app-approval.md) says so now. Its section came off the site and its screens came out of the prototype on December 28, 2026, replaced by this one. A link to its old start, `approve`, opens this one. The mock API still serves its side.
- That a texted code “follows a number to another SIM and can be read out to a caller”, as the site puts it, is common knowledge about text messages and is not measured or cited here.

## How America looks

Looked at December 28, 2026. Sahil Lavingia asked for America to match America.gov and Treasury’s Trump Accounts app. Neither site could be opened where this was written: america.gov and trumpaccounts.gov are blocked there. America.gov was read as text through a fetch tool and seen in one screenshot of its home page that someone else had published. The Trump Accounts app was seen only in the nine screenshots on [its App Store listing](https://apps.apple.com/us/app/trump-accounts-official-app/id6767364919). Nobody at America.gov, at Treasury, or at the studio and companies credited in those screenshots has seen or agreed to any of this.

- **What was taken from them.** A warm white page, near-black ink, one deep navy for buttons, pale chips and tracks, a serif for headlines and figures, green for money, gold for seals, a small flag beside the name, and the idea of an account drawn as an engraved certificate with Treasury’s seal as a gold coin. Colours were read off those pictures by eye and then adjusted for contrast, so none is a published brand value.
- **What is ours.** Every layout, every icon, the flag drawing, and the certificates. The frame on a certificate is a braid of two waves and a ring at each corner, computed from the card’s size in `expo/src/components/faces/certificate.tsx`. It is not traced from the app’s artwork. Apart from the Trump Accounts icon already listed under the marks, no image from America.gov or from the app is in the repository.
- **The typeface.** America prints in the phone’s own font unless the `americaFont` flag is on. We could not read America.gov’s stylesheet, so we do not know which typeface it uses. The flag sets titles in [Newsreader](https://github.com/productiontype/Newsreader), which looked closest to the headline in the screenshot, and the Trump Accounts stand-in’s in [Instrument Serif](https://github.com/Instrument/instrument-serif), a narrow serif chosen for the same reason. Both are under the SIL Open Font License; the licences are beside the files in `expo/assets/fonts/`, which `expo/scripts/make_fonts.py` cuts from the copies in [google/fonts](https://github.com/google/fonts). Neither is claimed to be the real sites’ typeface.
- **The flag.** America’s icon is the United States flag, which is in the public domain: thirteen stripes and fifty stars, drawn by `expo/scripts/make_flag.py`. The red and blue are common screen approximations of the flag’s colours, not an official specification. The icon is square and its union is half its width, so the stars survive at icon size. Those are not the flag’s real proportions.
- **Treasury’s seal as a coin.** The seal is the one already listed under the marks, printed in one colour on a gold disc. It marks what Treasury holds in this concept: a child’s account. It does not mean Treasury issued the card.

## Existing examples carried forward

- [TSA accepts physical Department of Defense IDs](https://www.tsa.gov/travel/security-screening/identification). See [TSA’s military traveler guidance](https://www.tsa.gov/travel/tsa-cares/military-travelers) and [Defense Travel Management Office](https://www.travel.dod.mil/About/News/Article/Article/4197736/dod-guidance-on-foreign-travel/) on using a DoD ID number as a Known Traveler Number and opting in for DoD civilians. The phone badge and release to an airline remain proposals.
- [The IRS’s Refunds page](https://www.irs.gov/refunds) says when a refund’s status is available and points to its page on direct deposit (read 2026-12-29). The button on the sample IRS letter goes there. The IRS account, the approved refund, the letter and the line “We send it to the bank account on your return” are invented, in the IRS’s voice. An earlier version had the person claim the refund in America and choose a bank for an instant deposit over the FedNow Service. That was removed on 2026-12-29, and the two bank icons it used went with it. Nothing here says when or how the IRS pays a real refund.
- [IRS Form 4547](https://www.irs.gov/forms-pubs/about-form-4547) concerns Trump Account elections. This wallet illustrates a parent's access to a child’s records. It does not establish custody or file an election.

## Shape and material

These are drawings at screen resolution, viewed from one side. The nominal dimensions below are the real documents’. In the wallet every card spans the content width with the interface’s corner, and is at most as tall as its document’s ratio allows at that width. A shorter card keeps its elements and spreads them across the width. The upright badges are redrawn as landscape cards, and the passport page has round corners on all sides.

| Example | Width × height, corner radius | Basis and limits |
| --- | --- | --- |
| Utah and North Carolina driver licenses | 85.60 × 53.98 mm, 3.18 mm | [AAMVA DL/ID design standard](https://aamva.org/getmedia/feab821e-baa5-4524-b865-3eb172b51acd/2026-DLID-Card-Design-Standard.pdf) and [ICAO Doc 9303 part 5, figure 2](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p5_cons_en.pdf#page=10). Use the physical ID-1 envelope as a design choice for the phone. Utah borrows the round portrait, ice blue and navy of the [GET app](https://play.google.com/store/apps/details?id=com.getgroupna.mdl.app.utah). [NCDMV](https://www.ncdot.gov/dmv/license-id/Pages/new-license-id-cards.aspx) describes its polycarbonate card and state imagery. The mountain lines, dogwood, ghost drawings and highlights are original. |
| U.S. passport photo page | 125 × 88 mm, 3.18 mm on the free corners | [ICAO Doc 9303 part 4, figure 2](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p4_cons_en.pdf#page=11). The binding edge is straight. [State Department](https://travel.state.gov/en/passports/apply/help/security-design.html) describes the polycarbonate data page and one-letter, eight-digit passport number. The labels follow the [U.S. Antarctic Program’s annotated example, p. 16](https://www.usap.gov/usapgov/travelAndDeployment/documents/23-24%20e%20packet.pdf#page=16). Dates follow [ICAO part 3, §3.8](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p3_cons_en.pdf#page=14). This wallet contains a passport book. It has no separate passport card. No machine-readable zone, signature, laser features or chip data. |
| Social Security card | About 3 9/16 × 2 3/16 in, square | [GPO Form SSA-3000 specifications, perforations and marginal punching](https://www.gpo.gov/docs/default-source/contract-pricing/washington-dc/ab0381s.pdf#page=24). The vertical tear line sits 4 1/16 in from the edge of the carrier. Subtract an estimated half-inch feed strip. Use the written height of 2 3/16 in. The drawing in Exhibit C differs. Cross-checked the resulting ratio of 1.63 against the Social Security card illustration in the [USCIS handbook](https://www.uscis.gov/book/export/html/59502). This is an estimate of the detached sheet. [SSA describes the paper](https://www.ssa.gov/history/reports/ssnreportc3.html). No digits or signature on the drawing. |
| Employee PIV and Common Access Card | 53.98 × 85.60 mm upright, 3.18 mm | [NIST FIPS 201-3 §4](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.201-3.pdf#page=50) and [front layout](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.201-3.pdf#page=61), [DoD CAC](https://www.cac.mil/Common-Access-Card/), ID-1 dimensions above. Affiliation, organization, date and decorative contact pad. The [Army explains eligible members’ use of a DoD ID number for TSA PreCheck](https://www.army.mil/article/213648/tsa_allows_military_to_precheck_during_travel). The wallet’s traveler record is a separate statement. |
| Veteran ID Card | 85.60 × 53.98 mm, 3.18 mm | Modeled on a wallet-size ID using the same ID-1 reference. [VA says](https://www.va.gov/records/get-veteran-id-cards/vic/) new cards have been digital since September 2022 and existing physical cards still work. No exact dimensions or stock verified for the digital image. |
| America the Beautiful pass | 3 3/8 × 2 1/8 in, about 1/8 in | [GPO program 144-S](https://www.gpo.gov/docs/default-source/contract-pricing/washington-dc/ab0144s.pdf#page=10) specifies the trim, lamination and rounded corners. The radius is a design estimate. See [USGS military passes](https://store.usgs.gov/MilitaryPass) and [NPS eligibility and proof](https://www.nps.gov/planyourvisit/veterans-and-gold-star-families-free-access.htm). The mountain scene is original. Bringing photo ID is still necessary. |
| Verified person, Utah Medicaid coverage, Family, child’s account, delegate and traveler number | 350 × 148 design units, 21-unit corners | A wallet statement has its own wider shape and a dashed seam beside the seal. All marks identify the examples’ sources. No agency issues these wallet statements in this design today. In America the same statements are drawn as certificates; see [How America looks](#how-america-looks). |

## Where the marks came from

These are local, screen-size versions of public marks. We used the symbol in a lockup where the adjoining text already names the organization. The marks do not indicate endorsement. All people and document numbers are fictional. No real ID image, hologram or working barcode is part of the design.

| Mark | Public source |
| --- | --- |
| Utah Driver License Division | [DLD seal](https://secure.utah.gov/dlexams/images/logos/dld-logo.png) |
| North Carolina Division of Motor Vehicles | [NCDOT DMV masthead](https://www.ncdot.gov/_layouts/15/NCDOT.RNR.Branding/assets/images/logos/NC-transportation-logo-suitebar-DMV.png?rev=20180710) |
| Login.gov and General Services Administration | [Login.gov icon](https://www.login.gov/apple-touch-icon.png), [wordmark](https://www.login.gov/assets/img/logo.svg), [white button mark](https://developers.login.gov/assets/img/logo-white.svg) and [GSA seal](https://www.gsa.gov/sites/gsa.gov/themes/custom/gsa/Seal_final_082726.png) |
| Department of State and U.S. flag | [State eForms header](https://eforms.state.gov/Images/flag-and-dos-seal.svg) |
| Social Security Administration | [SSA seal](https://secure.ssa.gov/acu/ophandler/images/ssa-logo.svg) |
| Veterans Affairs and U.S. Army | [VA header seal](https://www.va.gov/img/header-logo.png) and [Army seal](https://www.army.mil/e2/images/rv7/universal/army_seal.jpg) |
| National Park Service | [NPS arrowhead](https://www.nps.gov/theme/assets/dist/images/branding/logo.png) |
| Internal Revenue Service | [IRS masthead](https://www.irs.gov/themes/custom/pup_irs_barrio/logo.svg), white in the header and recolored blue in the Login.gov partner logo. The stand-in’s icon and the small IRS tiles in the apps are the seal alone, white on `#004C97`: both were read from the icon on [the IRS’s App Store page](https://apps.apple.com/us/app/irs2go/id414113282) on December 28, 2026, and the seal was cut from it. The app behind that icon here is a stand-in, not the IRS’s app |
| Treasury, Bureau of the Fiscal Service and Trump Accounts | [Treasury seal](https://home.treasury.gov/themes/custom/hamilton/logo.svg), [Fiscal Service symbol](https://fiscal.treasury.gov/themes/custom/fiscal/bfs-logo-blue.svg) and [Trump Accounts icon](https://trumpaccounts.gov/favicon.ico). Where that icon stands large beside America’s, on the two pages where Trump Accounts offers its ID check, it is the same icon at a larger size, read from [the app’s App Store page](https://apps.apple.com/us/app/trump-accounts-official-app/id6767364919) on December 29, 2026 |
| Transportation Security Administration and Customs and Border Protection | [TSA seal](https://www.tsa.gov/profiles/tsad8_gov/themes/custom/tsa_uswds/logo.svg) and [CBP lockup](https://www.cbp.gov/profiles/cbpd8_gov/themes/custom/cbpd8_gov_theme/CBPwSealwhite_225x69.png) |
| Utah Department of Workforce Services | [DWS masthead](https://jobs.utah.gov/images/logo.png) in the header of the two DWS pages and the [DWS site icon](https://dws.utah.org/img/apple-touch-icon-144-precomposed.png) beside DWS rows |
| Utah Medicaid | [Utah Medicaid site icon](https://medicaid.utah.gov/wp-content/uploads/2026/07/cropped-site-icon-512.png), the state’s beehive mark, on the coverage card and its row |

## Portraits and invented values

OpenAI ImageGen made four synthetic portraits for this concept on December 13, 2026, without reference photos. Each fictional adult has one neutral license portrait and one different phone selfie. The app uses the same low-resolution portrait on each of that person’s credentials. The wallet includes no photographs from people’s records.

The [National Traffic Safety Institute’s format list](https://ntsi.com/drivers-license-format/) describes Utah numbers as four to ten digits. Nine digits fit that range. This is a plausibility check, not an issuer validation. All numbers, dates and street addresses are invented for the story. City names are real. There is no registry lookup and no assertion that every imaginary number or address is unassigned.

## Passport chip test data

What the passport reader and the evidence check are tested with, and under what terms. **No real person’s passport data is in this repo or was used to test it**: no data group, security object or document-signer certificate taken from a real document. Looked at on 2026-12-16.

| Data | Where it is used | Source and terms |
| --- | --- | --- |
| Basic Access Control worked example: zone information, keys, session, protected commands | `expo/src/chip/icao.test.ts` | [ICAO Doc 9303 part 11](https://www.icao.int/publications/doc-series/doc-9303), appendix D. ICAO publishes Doc 9303 for free download and keeps its copyright; the document carries no licence for reuse. Only the short example values a reader must reproduce are copied, which is what the appendix is for |
| PACE worked examples: generic and integrated mapping, ECDH and DH | `pace.test.ts`, `pace-variants.test.ts` | Doc 9303 part 11, appendices G, H and I. Same terms |
| Specimen data groups: a TD2 first data group for the invented holder “Anna Maria Eriksson” of “Utopia”, and a data group 11 for “John J Smith” of “Anytown” | `expo/src/chip/specimen.test.ts` | Doc 9303 part 10, appendix A worked examples, the hex as transcribed in [gmrtd](https://github.com/gmrtd/gmrtd) `document/sample_document.go` (MIT). Same ICAO terms for the values themselves. The people and the country are the standard’s inventions |
| Machine readable zones for the camera tests | `mrz-scan.test.ts` and the Vision fixture | Built by the repo’s own `buildMrz` for invented documents, and pages drawn for the fixture |
| An emulated chip with its own made-up country certificate, signer, keys and holder | `emulator.ts`, `sample.ts`, most reader tests, the browser harness | Made in this repo by `scripts/make_chip.ts`. Belongs to no country and no person |
| Country signing certificates of real states | `masterlist.ts`, `trust.test.ts` | The German (BSI) and Dutch (npkd.nl, CC BY 4.0) master lists; see `expo/src/chip/COVERAGE.md`. These are public certificates of issuing states, not anyone’s passport data |

### The pictures on the scan screen

The passport scan screen in the production profile shows pictures of a passport book: its cover, a mask of the cover’s foil, and six inner visa pages (pages 8, 9, 17, 18, 28 and 29). They are in `expo/assets/passport/`.

- **Where they came from.** Sahil supplied them on 2026-12-17, from his own Motion artifact “Passport chip scan”. We do not know where the photographs were taken or who took them, so no licence is recorded for them here.
- **Review.** The State Department has not reviewed or approved their use. Nothing in the app or this repo says otherwise.
- **What was checked.** Each of the eight files was looked at before it was committed. None shows a person’s name, a portrait, a document number belonging to a person, a machine readable zone, a signature or a barcode. The six inner pages each carried a perforated specimen number at the foot (“A1234567A”, mirrored on left-hand pages); the bottom 86 of 626 pixel rows of each page were blurred so no number can be read in the copies here. The cover and the foil mask are unchanged.
- **What is drawn, not photographed.** The photo page shown at the camera step is a drawing with a blank oval, bars and two rows of marks, with no letters. The small eagle in the page corners and the chip mark are drawn by the app.

Looked for and not used:

- **A public, complete specimen chip** (data groups, a security object and the test country certificate that signed it, all fictitious). None was found. BSI TR-03105 part 5.1 describes test certificate profiles, and part 3.2 says the document vendor makes the keys and certificates for a conformity test and hands them to the lab; neither publishes files. So the signature and chain checks are still tested only against the chip this repo makes for itself and the real master lists.
- **gmrtd’s security object sample**, which its source describes as a “real-world AT sample”, and the document-signer certificates in [pymrtd](https://github.com/ZeroPass/pymrtd)’s tests. A security object from a real passport holds the hashes of one person’s data and was made from their document. Not copied, not run.
- **JMRTD** (LGPL). Its test resources were not inspected; nothing was taken from it.

## A park permit and a license plate

Checked December 29, 2026.

- `examples/agency-ui/` stands in for [overnight backcountry permits at Canyonlands National Park](https://home.nps.gov/cany/planyourvisit/backcountrypermits.htm), which are needed for any overnight trip there and are [reserved on Recreation.gov](https://www.recreation.gov/permits/4675315) with a named trip leader. Asking for a verified identity is this concept’s idea, not a rule of the park’s. The National Park Service has not seen this or agreed to it.
- A record request from the Utah DMV asks about its [disabled veteran plate](https://dmv.utah.gov/plates/disabledveteran). Today the DMV takes a letter that certifies the status, from Utah’s veterans department or a military entity. That it would take a VA rating in its place is assumed.
