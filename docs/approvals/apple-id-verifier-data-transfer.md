# Apple ID Verifier, Data Transfer: request draft

Form: https://developer.apple.com/contact/request/id-verifier/ . The **Account Holder** of the Apple Developer
Program account submits it. It is granted per bundle ID. Entitlement:
`com.apple.developer.proximity-reader.identity.read`, with document types and elements.

> **Before sending.** Apple asks for the legal requirement behind each data element. This project is a design
> concept and has no such requirement of its own. Do not send this until a real program with a real legal basis is
> the applicant. Every citation below is a blank on purpose.

## Answers

| Question | Answer |
| --- | --- |
| Organization | `[[LEGAL ENTITY NAME]]` |
| Account Holder | `[[NAME, EMAIL]]` |
| Team ID | `[[APPLE TEAM ID]]` |
| Bundle ID | `[[BUNDLE ID]]` (today: `com.sahillavingia.walletconcept`) |
| App name | `[[APP NAME]]` |
| What the app does | Reads a mobile driver's license or state ID from another person's phone, in person, to confirm identity for `[[THE SERVICE]]`. |
| Why Display Only is not enough | `[[WHY THE APP MUST RECEIVE THE DATA RATHER THAN SHOW IT, FOR EXAMPLE: THE RESULT MUST BE RECORDED AGAINST A CASE]]` |
| Document types | Driver's license or state ID (`org.iso.18013.5.1.mDL`). `[[ADD OTHERS ONLY IF NEEDED]]` |
| Locations where it will be used | `[[LOCATIONS: ADDRESSES OR KINDS OF SITE, AND STATES]]` |
| Who will operate it | `[[STAFF ROLES]]` |
| Retention | `[[WHAT IS KEPT, WHERE, FOR HOW LONG, AND THE SCHEDULE OR POLICY THAT SAYS SO]]`. The code as written keeps nothing: results stay on the screen and are gone when it closes. |
| Third parties that process the data | `[[NONE, OR A LIST]]` |
| Privacy policy URL | `[[URL]]` |

## Data elements and the legal basis for each

The in-person reader in this repository asks for these (`expo/login/app/nearby.tsx`). Ask for fewer if you can.

| Element | Why it is asked for | Legal requirement |
| --- | --- | --- |
| Given name | To match the person to a record | `[[CITATION]]` |
| Family name | To match the person to a record | `[[CITATION]]` |
| Date of birth | To match the person to a record | `[[CITATION]]` |
| Age 21 or over | `[[ONLY IF AGE MATTERS]]` | `[[CITATION]]` |
| Portrait | To compare with the person present | `[[CITATION]]` |
| Issuing authority | To show which state vouches for the ID | `[[CITATION]]` |
| Expiry date | To refuse an expired ID | `[[CITATION]]` |

## Commitments Apple asks for

- Tell Apple before any expanded use: new locations, new groups of people, new goods or services, new elements.
- `[[CONFIRM THE ORGANIZATION ACCEPTS THIS]]`
