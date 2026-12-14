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

## Identity proofing

- [Utah Driver License Division](https://dld.utah.gov/utah-mdl/) calls the credential the Utah Mobile Driver License. [Utah’s usage page](https://dld.utah.gov/mdl-usage/) describes ISO 18013-5. [GET Group North America](https://getgroupna.com/solutions/digital-id/get-mobile-id/) publishes the [Utah GET Mobile ID app](https://play.google.com/store/apps/details?id=com.getgroupna.mdl.app.utah). The proposed request models an existing holder. [State-Endorsed Digital Identity](https://sedi.utah.gov/residents/) is a separate Utah program.
- [ISO/IEC TS 18013-7:2025](https://www.iso.org/standard/91154.html) covers remote presentation. The sample uses the terminology and mobile document query structure in [OpenID for Verifiable Presentations 1.0, appendix B.2](https://openid.net/specs/openid-4-verifiable-presentations-1_0-final.html#name-iso-mdoc). The same-device handoff is illustrated. The query selects six elements from `org.iso.18013.5.1` and asks to retain only the name and birth date. There is no claim that GET supports this exact profile.
- [COSE signing structure](https://www.rfc-editor.org/rfc/rfc9052#section-4.4) and [Web Crypto](https://www.w3.org/TR/WebCryptoAPI/#ecdsa) underpin the local signature check. The fixture rebuilds the issuer item digests and mobile security object and verifies a test signature in browsers with Web Crypto. This small fixed example does not parse arbitrary credentials, check a certificate path, authenticate a device or perform a face or liveness test.
- [NIST SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a.html), especially §§2.2, 4.2 and table 6, gives a mobile license as an example of evidence that can qualify as SUPERIOR. One qualifying piece can meet the evidence count at IAL2. Real proofing still requires identity resolution, issuer and evidence validation, attribute checks, holder verification, enrollment and safeguards against fraud. The sample assumes a trusted issuer, a device check and a validated contact. It does not establish a real assurance level or measure elapsed time.
- [Login.gov’s December 2025 roadmap, p. 17](https://login.gov/docs/login-gov-roadmap-dec-2025.pdf#page=17) describes a demonstration with NIST’s NCCoE, states and vendors. [Accepted ID types](https://www.login.gov/help/verify-your-identity/accepted-id-type/) now include some mobile licenses or state IDs in digital wallets including Google Wallet and Samsung Wallet, depending on device, state and wallet. We found no confirmation of this Utah-to-Login.gov exchange. [IRS sign-in guidance](https://www.irs.gov/help/creating-an-account-for-irsgov) lists Login.gov and ID.me. The particular consent, level, existing account link and one-approval outcome are design assumptions.
- [Login.gov’s identity check](https://www.login.gov/help/verify-your-identity/overview/) currently asks for an SSN and points anyone missing required information to the service they need. [In-person verification](https://www.login.gov/help/verify-your-identity/verify-your-identity-in-person/) for participating services starts online and requires the same physical state ID or license at a participating Post Office. The [IRS limits ITINs to federal tax purposes](https://www.irs.gov/tin/itin/individual-taxpayer-identification-number-itin) for people who need a taxpayer number and aren’t eligible for an SSN. The example without an SSN proposes an agency review with separate identity evidence. It assigns no tax identifier. The four alternate paths are short simulations that return to the full sample wallet.

## IRS sign-in and alerts

- The IRS [Publication 6202, pp. 7–8](https://www.irs.gov/pub/irs-pdf/p6202.pdf#page=8) shows the blue Login.gov button, the two-tier navigation and account sections. [Individual Online Account](https://www.irs.gov/payments/online-account-for-individuals) describes the service. We used its [regular](https://www.irs.gov/themes/custom/pup_irs_barrio/fonts/source-sans-pro/fonts/sourcesans3-regular.woff2) and [bold](https://www.irs.gov/themes/custom/pup_irs_barrio/fonts/source-sans-pro/fonts/sourcesans3-bold.woff2) Source Sans 3, with the [font license](../../../expo/assets/fonts/OFL.txt). The IRS style sheet uses #00599c and #002d62. We adapted the page for a phone and one sign-in provider. All account data and the link to the wallet are invented.
- [Login.gov’s buttons](https://developers.login.gov/user-experience/sign-in-sign-out/) recommend “Sign in” or “Sign in with Login.gov” for existing users. The owner chose “Continue with Login.gov” for this concept. The [agency logo guide](https://developers.login.gov/user-experience/agency-logo/) places the partner to the right. The [public site](https://www.login.gov/) uses Public Sans. The choice, consent and return screens are our design. An authenticated device, a validated contact and a prior IRS account link are assumptions. Signing out of one site in this model leaves the device signed in to Login.gov.
- [Google’s unfamiliar activity guide](https://support.google.com/accounts/answer/7305876?hl=en) informed the questions and the invitation to review other activity. The confirmation arrives *after* access in this design. It is a local banner. No notification service, device detection, location lookup, shared cookie or real IRS session is involved. The account state changes immediately in memory and resets on reload. A real service would need a trusted session, risk assessment, recovery and a way for the agency to revoke access promptly.
- [Browser camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) depends on context, permissions and hardware. The browser requests the front camera without audio. It stops the stream at capture and clears the local canvas after the check. The two faces are never compared algorithmically. The blink instruction is a cue. Neither identity verification nor liveness is performed on a visitor. The alternate photo is synthetic. The wait is scripted.

## At the airport

- [TSA’s Digital ID overview](https://www.tsa.gov/digital-id) and [participating states and eligible wallets](https://www.tsa.gov/digital-id/participating-states) distinguish acceptance at select checkpoints from issuance. The list includes Utah’s GET app through December 31, 2026 and notes a May 4, 2027 end date for West Virginia. The [REAL ID waiver list](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls) answers a different question. Carry acceptable physical ID. TSA would need to accept a Login.gov attestation. The three fields, one-minute lifetime and no-retention reader are choices for the proposed demonstration, not a TSA data policy. QR and tap both run locally, with no scanning or NFC.
- [CBP’s Mobile Passport Control page](https://www.cbp.gov/travel/us-citizens/mobile-passport-control) lists Salt Lake City and Charlotte. It describes eligible travelers submitting travel details, declarations and a self-photo up to four hours before landing. See also [CBP’s help article](https://www.help.cbp.gov/s/article/Article-1366?language=en_US). At the airport travelers still bring the passport and complete inspection with a CBP officer and confirmation photo. The sample shows one purchase and illustrates the wallet matching the passport photo before a traveler approves one simulated submission two hours before arrival. It cannot file a declaration, produce a travel document or grant admission.
- [Global Entry Mobile](https://www.help.cbp.gov/s/article/Article-1895) serves eligible trusted travelers. [CBP Home](https://www.help.cbp.gov/s/article/Article-1911?language=en_US) includes departure services. The prototype uses Mobile Passport Control for context. It does not replace those apps or imply that CBP accepts a Login.gov wallet.

## Shape and material

These are drawings at screen resolution, viewed from one side. Ratios come from the nominal dimensions below. The scale changes to fit the viewport and stays the same on both axes. A compact copy, the pocket and the little source tiles use the same ratios as their open counterparts. The badges turn upright on opening.

| Example | Width × height, corner radius | Basis and limits |
| --- | --- | --- |
| Utah and North Carolina driver licenses | 85.60 × 53.98 mm, 3.18 mm | [AAMVA DL/ID design standard](https://aamva.org/getmedia/feab821e-baa5-4524-b865-3eb172b51acd/2026-DLID-Card-Design-Standard.pdf) and [ICAO Doc 9303 part 5, figure 2](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p5_cons_en.pdf#page=10). Use the physical ID-1 envelope as a design choice for the phone. Utah borrows the round portrait, ice blue and navy of the [GET app](https://play.google.com/store/apps/details?id=com.getgroupna.mdl.app.utah). [NCDMV](https://www.ncdot.gov/dmv/license-id/Pages/new-license-id-cards.aspx) describes its polycarbonate card and state imagery. The mountain lines, dogwood, ghost drawings and highlights are original. |
| U.S. passport photo page | 125 × 88 mm, 3.18 mm on the free corners | [ICAO Doc 9303 part 4, figure 2](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p4_cons_en.pdf#page=11). The binding edge is straight. [State Department](https://travel.state.gov/en/passports/apply/help/security-design.html) describes the polycarbonate data page and one-letter, eight-digit passport number. The labels follow the [U.S. Antarctic Program’s annotated example, p. 16](https://www.usap.gov/usapgov/travelAndDeployment/documents/23-24%20e%20packet.pdf#page=16). Dates follow [ICAO part 3, §3.8](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p3_cons_en.pdf#page=14). This wallet contains a passport book. It has no separate passport card. No machine-readable zone, signature, laser features or chip data. |
| Social Security card | About 3 9/16 × 2 3/16 in, square | [GPO Form SSA-3000 specifications, perforations and marginal punching](https://www.gpo.gov/docs/default-source/contract-pricing/washington-dc/ab0381s.pdf#page=24). The vertical tear line sits 4 1/16 in from the edge of the carrier. Subtract an estimated half-inch feed strip. Use the written height of 2 3/16 in. The drawing in Exhibit C differs. Cross-checked the resulting ratio of 1.63 against the Social Security card illustration in the [USCIS handbook](https://www.uscis.gov/book/export/html/59502). This is an estimate of the detached sheet. [SSA describes the paper](https://www.ssa.gov/history/reports/ssnreportc3.html). No digits or signature on the drawing. |
| Employee PIV and Common Access Card | 53.98 × 85.60 mm upright, 3.18 mm | [NIST FIPS 201-3 §4](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.201-3.pdf#page=50) and [front layout](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.201-3.pdf#page=61), [DoD CAC](https://www.cac.mil/Common-Access-Card/), ID-1 dimensions above. Affiliation, organization, date and decorative contact pad. The [Army explains eligible members’ use of a DoD ID number for TSA PreCheck](https://www.army.mil/article/213648/tsa_allows_military_to_precheck_during_travel). The wallet’s traveler record is a separate statement. |
| Veteran ID Card | 85.60 × 53.98 mm, 3.18 mm | Modeled on a wallet-size ID using the same ID-1 reference. [VA says](https://www.va.gov/records/get-veteran-id-cards/vic/) new cards have been digital since September 2022 and existing physical cards still work. No exact dimensions or stock verified for the digital image. |
| America the Beautiful pass | 3 3/8 × 2 1/8 in, about 1/8 in | [GPO program 144-S](https://www.gpo.gov/docs/default-source/contract-pricing/washington-dc/ab0144s.pdf#page=10) specifies the trim, lamination and rounded corners. The radius is a design estimate. See [USGS military passes](https://store.usgs.gov/MilitaryPass) and [NPS pass use](https://www.nps.gov/planyourvisit/passes.htm). The mountain scene is original. Bringing photo ID is still necessary. |
| Verified person, Verified payee, refund, Family, child’s account, delegate and traveler number | 350 × 148 design units, 21-unit corners | A wallet statement has its own wider shape and a dashed seam beside the seal. All marks identify the examples’ sources. No agency issues these wallet statements in this design today. |

## Where the marks came from

These are local, screen-size versions of public marks. We used the symbol in a lockup where the adjoining text already names the organization. The marks do not indicate endorsement. All people and document numbers are fictional. No real ID image, hologram or working barcode is part of the design.

| Mark | Public source |
| --- | --- |
| Utah Driver License Division | [DLD seal](https://secure.utah.gov/dlexams/images/logos/dld-logo.png) |
| GET Mobile ID | [GET Group North America’s Utah app listing](https://play.google.com/store/apps/details?id=com.getgroupna.mdl.app.utah) |
| North Carolina Division of Motor Vehicles | [NCDOT DMV masthead](https://www.ncdot.gov/_layouts/15/NCDOT.RNR.Branding/assets/images/logos/NC-transportation-logo-suitebar-DMV.png?rev=20180710) |
| Login.gov and General Services Administration | [Login.gov icon](https://www.login.gov/apple-touch-icon.png), [wordmark](https://www.login.gov/assets/img/logo.svg), [white button mark](https://developers.login.gov/assets/img/logo-white.svg) and [GSA seal](https://www.gsa.gov/sites/gsa.gov/themes/custom/gsa/Seal_final_082726.png) |
| Department of State and U.S. flag | [State eForms header](https://eforms.state.gov/Images/flag-and-dos-seal.svg) |
| Social Security Administration | [SSA seal](https://secure.ssa.gov/acu/ophandler/images/ssa-logo.svg) |
| Veterans Affairs and U.S. Army | [VA header seal](https://www.va.gov/img/header-logo.png) and [Army seal](https://www.army.mil/e2/images/rv7/universal/army_seal.jpg) |
| National Park Service | [NPS arrowhead](https://www.nps.gov/theme/assets/dist/images/branding/logo.png) |
| Internal Revenue Service | [IRS masthead](https://www.irs.gov/themes/custom/pup_irs_barrio/logo.svg), white in the header and recolored blue in the Login.gov partner logo |
| Treasury, Bureau of the Fiscal Service and Trump Accounts | [Treasury seal](https://home.treasury.gov/themes/custom/hamilton/logo.svg), [Fiscal Service symbol](https://fiscal.treasury.gov/themes/custom/fiscal/bfs-logo-blue.svg) and [Trump Accounts icon](https://trumpaccounts.gov/favicon.ico) |
| Transportation Security Administration and Customs and Border Protection | [TSA seal](https://www.tsa.gov/profiles/tsad8_gov/themes/custom/tsa_uswds/logo.svg) and [CBP lockup](https://www.cbp.gov/profiles/cbpd8_gov/themes/custom/cbpd8_gov_theme/CBPwSealwhite_225x69.png) |
| Chase and Wells Fargo, retained from the base | [Chase](https://www.chase.com/etc/designs/chase-ux/favicon-120.png) and [Wells Fargo](https://www17.wellsfargomedia.com/assets/images/icons/icon-normal_128x128.png) |

## Portraits and invented values

OpenAI ImageGen made four synthetic portraits for this concept on December 13, 2026, without reference photos. Each fictional adult has one neutral license portrait and one different phone selfie. The app uses the same low-resolution portrait on each of that person’s credentials. The wallet includes no photographs from people’s records. The Utah fixture signs the actual JPEG the app displays.

The [National Traffic Safety Institute’s format list](https://ntsi.com/drivers-license-format/) describes Utah numbers as four to ten digits. Nine digits fit that range. This is a plausibility check, not an issuer validation. All numbers, dates and street addresses are invented for the story. City names are real. There is no registry lookup and no assertion that every imaginary number or address is unassigned.
