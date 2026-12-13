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

## At the airport

- [TSA’s Digital ID overview](https://www.tsa.gov/digital-id) and [participating states and eligible wallets](https://www.tsa.gov/digital-id/participating-states) distinguish acceptance at select checkpoints from issuance. The list includes Utah’s GET app through December 31, 2026 and notes a May 4, 2027 end date for West Virginia. The [REAL ID waiver list](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls) answers a different question. Carry acceptable physical ID. TSA would need to accept a Login.gov attestation. The three fields, one-minute lifetime and no-retention reader are choices for the proposed demonstration, not a TSA data policy. QR and tap both run locally, with no scanning or NFC.
- [CBP’s Mobile Passport Control page](https://www.cbp.gov/travel/us-citizens/mobile-passport-control) lists Salt Lake City and Charlotte. It describes eligible travelers submitting travel details, declarations and a self-photo up to four hours before landing. See also [CBP’s help article](https://www.help.cbp.gov/s/article/Article-1366?language=en_US). At the airport travelers still bring the passport and complete inspection with a CBP officer and confirmation photo. The sample shows one purchase and illustrates the wallet matching the passport photo before a traveler approves one simulated submission two hours before arrival. It cannot file a declaration, produce a travel document or grant admission.
- [Global Entry Mobile](https://www.help.cbp.gov/s/article/Article-1895) serves eligible trusted travelers. [CBP Home](https://www.help.cbp.gov/s/article/Article-1911?language=en_US) includes departure services. The prototype uses Mobile Passport Control for context. It does not replace those apps or imply that CBP accepts a Login.gov wallet.
