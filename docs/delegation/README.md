# One way to act for someone, at every agency

A design, by Sahil Lavingia, for how Login.gov could let one person act for another at any agency that already uses it
for sign-in: a tax professional for a client, a veterans’ organization for a veteran, a relative for a parent. It is a
personal concept, not an official Login.gov or GSA product or plan. No agency, no state and nobody at the Multistate
Tax Commission has asked for it, reviewed it or agreed to it, and every person, organization and reference number in
it is invented.

It is built far enough to run, and [it runs in a browser with nothing behind it](https://slavingia.github.io/gsa/delegate/).
[`delegate/`](../../delegate/) is the service and [`openapi.yaml`](openapi.yaml) is its API. Four pages are the four
sides: [a representative](../../examples/representative/) and [the person](../../delegate/person/), who both stand in
for the Login.gov app, [an agency’s desk](../../examples/agency-record/), and [the agency’s own app](../../examples/agency-site/).
[What is real and what is acted](#what-is-real-and-what-is-acted) says exactly how far.

## The idea

Every agency lets one person act for another, and every agency built that alone. The IRS has a file of who represents
whom, two forms that feed it and an online account for tax professionals. VA has two forms of its own, an accreditation
office and a portal. SSA has a form and a portal. Each state tax agency has its own. A person with a tax preparer, a
veterans’ service officer and a parent to look after signs different paper at each, and has no one place to see who can
act for them or to stop it.

The paper is the same shape everywhere. It names two people, lists what the second may do for the first, says for which
matters and until when, and both sign. Usually there are two forms: one to act for someone and one only to see their
records. [The table below](#the-same-two-forms-everywhere) sets them side by side.

Login.gov is the one thing these agencies can share. Where an agency uses it for sign-in, both people have an account,
and the agency has an identifier for each of them that only it holds
([a UUID that is different at every agency](https://developers.login.gov/support)). So the signing can happen once, in
one place, for all of them:

1. The agency registers its form as a template: what a representative may do, what they never may, which matters and
   years can be named, who signs, and what happens to earlier appointments.
2. A representative picks the form, ticks what they need and gets a code. They hand the code to their client
   themselves. Nobody is looked up. It also runs the other way: the person starts and hands the code over.
3. The person enters the code in the Login.gov app. The app draws the request from the agency’s template, with the
   representative’s verified name and what the agency lists them as. The person can take things out, approve or
   decline.
4. Login.gov sends the agency a signed statement of what the two of them signed. The agency writes it into its own
   file, or refuses. Until it is recorded nobody can act.
5. The representative’s clients are a list in the Login.gov app. They choose one and go to the agency from there. The
   agency opens the same app the person uses, on that person’s account, with one banner on top that says who is
   acting for whom.
6. Before anything opens, the agency asks Login.gov whether the appointment stands at that moment, and gets a signed
   answer good for two minutes.
7. The person sees everyone who acts for them at every agency in one list, sees each time it was used, and ends any of
   them with one tap.

**Login.gov runs the signing. The agency keeps the meaning and the record.** The IRS still decides who may practice
before it, what Form 2848 allows and what its Centralized Authorization File says. It stops building the part that is
the same at VA: the consent screen, the list of a professional’s clients, and a second app for professionals.

## The same two forms, everywhere

| | To act for you | A lighter one, to see your records | How it is signed today |
| --- | --- | --- | --- |
| **IRS** | [Form 2848](https://www.irs.gov/instructions/i2848), Power of Attorney and Declaration of Representative | [Form 8821](https://www.irs.gov/instructions/i8821), Tax Information Authorization | Online for individuals: the professional asks in [Tax Pro Account](https://www.irs.gov/tax-professionals/tax-pro-account) and the taxpayer [checks a box in their online account](https://www.irs.gov/newsroom/tax-pros-can-use-their-irs-tax-pro-account-to-simplify-authorization-requests). Businesses: upload, mail or fax. |
| **VA** | [Form 21-22](https://www.va.gov/forms/21-22/) for an organization, [21-22a](https://www.va.gov/forms/21-22a/) for an individual | [Form 21-0845](https://www.va.gov/forms/21-0845/), to let VA share your information with someone | [An online tool](https://www.va.gov/get-help-from-accredited-representative/) or paper. Both sign. The form says [no notary is needed](https://www.vba.va.gov/pubs/forms/vba-21-22-are.pdf). |
| **SSA** | [Form SSA-1696](https://www.ssa.gov/online/ssa-1696.html), Claimant’s Appointment of a Representative | Form SSA-3288, [for someone who wants information and not to represent](https://secure.ssa.gov/poms.nsf/lnx/0203910040) | Paper, or [an online version both parties sign](https://www.ssa.gov/OP_Home/hallex/I-01/I-1-1-10.html). |
| **New York** | [Form POA-1](https://www.tax.ny.gov/poa) | [E-ZRep Form TR-2000](https://www.tax.ny.gov/online/tr-2000-1.htm), for a tax professional to see your information online and do some transactions | On POA-1, [stamped or electronically affixed signatures are not accepted](https://www.tax.ny.gov/poa/add-guidance.htm). |
| **California** | [FTB 3520-PIT](https://www.ftb.ca.gov/forms/misc/3520-pit-instructions.html) | [A Tax Information Authorization](https://www.ftb.ca.gov/poa) | [No electronic or stamped signatures](https://www.ftb.ca.gov/tax-pros/power-of-attorney/submit-a-power-of-attorney.html) on the form. |
| **Utah** | [TC-737](https://files.tax.utah.gov/propertytax/form/tc-737.pdf) | | The taxpayer’s signature [notarized, since June 1, 2026](https://files.tax.utah.gov/tax/commission/releases/2026-05-26-release.pdf). Electronic notarization counts. |
| **Six states at once** | [The Multistate Tax Commission’s form](https://mtc.gov/uniformity/universal-power-of-attorney/), taken by Colorado, Idaho, Illinois, Kansas, Texas and Utah per [its 2023 instructions](https://tax.colorado.gov/sites/tax/files/documents/Multistate_POA_Instructions_2023.pdf) | | In 2023 all six took a signature made in signing software, and four took a typed name. Utah’s notary rule came after. |

The IRS says of itself that it has [run these authorizations on two forms for years](https://www.irs.gov/about-irs/irs-provides-taxpayers-easier-faster-way-to-decide-who-can-represent-them-and-see-their-tax-records).
So has everyone else. That sameness is the whole case for doing it once.

## What exists, and what I take from it

| | What it does | What I take from it |
| --- | --- | --- |
| **IRS Tax Pro Account** | A professional [sends a request to a client’s online account](https://www.irs.gov/tax-professionals/tax-pro-account). For a power of attorney they must have authority to practice before the IRS. The client approves with a checkbox, within [120 days](https://www.irs.gov/pub/irs-access/p5533b_accessible.pdf), and it [reaches the Centralized Authorization File (CAF) in real time](https://www.irs.gov/request-a-power-of-attorney-poa-or-tax-information-authorization-tia). It is for requests to individuals only. | The IRS already built this ceremony and it works. The request, the approval, the waiting time and the record are all here as the IRS has them. What is new is that the same ceremony serves VA and a state, and that the person sees all of it in one place. |
| **The other routes at the IRS** | Forms 2848 and 8821 by upload, fax or mail, worked by hand. The Treasury Inspector General [found in 2018 that the IRS lacked procedures to check that these forms were valid](https://www.tigta.gov/reports/audit/improved-procedures-are-needed-prevent-fraudulent-use-third-party-authorization-forms). [In 2023 it counted](https://www.tigta.gov/sites/default/files/reports/2024-11/202340033fr.pdf) 22,421 requests through Tax Pro Account between July 2021 and September 2022, against 1.7 million sent through the IRS’s other online channels that could have gone through it. Fewer than half of the requests were approved by the client. | A signature on a form proves little. Two verified people approving on their own phones proves more. And an approval has to be asked for where the client already is. |
| **VA** | Two forms, an [accreditation office](https://www.va.gov/ogc/accreditation.asp) that decides who may represent, and [a portal where organizations accept or decline requests](https://www.sep.va.gov/sep/web/guest/faq) veterans send. | The same parts as the IRS under other names: a list the agency keeps, a form, two signatures, a record. VA’s runs from the veteran to the representative, so the design runs both ways. |
| **SSA** | One form, [signed online by both](https://www.ssa.gov/OP_Home/hallex/I-01/I-1-1-10.html), from a representative SSA has registered. | A third agency with the same parts. |
| **The Multistate Tax Commission’s form** | One power of attorney that six state tax agencies accept, with [each state’s differences written into the instructions](https://tax.colorado.gov/sites/tax/files/documents/Multistate_POA_Instructions_2023.pdf). | The states already tried to write this once, on paper. Its instructions are a list of the differences a template has to carry: who must sign, which acts must be named, what a new one does to an old one. |
| **Login.gov’s Rules of Use** | They now let a person “[authorize America.gov to act on your behalf with a participating agency application](https://login.gov/policy/rules-of-use/)”, separately for each application and set of actions, and withdraw it in their Login.gov account. | Login.gov already holds one kind of permission to act, for one actor. This is the same idea with a person as the actor and the agency’s form as the set of actions. |
| **OMB M-26-18** | [The memo that has agencies offer Login.gov on their public sites](https://www.whitehouse.gov/wp-content/uploads/2026/08/M-26-18-Scaling-Use-of-Login.gov-to-Deliver-a-Universal-Sign-on-for-Public-Services_3e1851.pdf) leaves out sites used only by organizations or by people acting for someone else, and encourages agencies to bring them in anyway. | Nothing requires an agency to do this. It has to be worth choosing, which means the agency gives up nothing it cares about. |
| **The Netherlands** | [DigiD Machtigen](https://www.government.nl/topics/online-access-to-public-services-european-economic-area-eidas/digid/authorising-someone-to-use-digid-to-manage-your-affairs-online) lets a person authorise a relative, a social worker or a tax adviser at the national sign-in, and [the tax administration takes it for an income tax return](https://www.belastingdienst.nl/wps/wcm/connect/en/individuals/content/digid-authorisation). A newer service is planned because [many agencies never connected](https://www.nldigitalgovernment.nl/netherlands-digitalisation-strategy-nds/dossierpostcontext/delegated-access-service-secure-login-for-someone-else/). | It works at the sign-in layer, and being available is not the same as being adopted. |

## A form is a template

An agency does not write code for its form. It registers a description, the way it registers a notification template,
and a person at Login.gov reviews it. [`delegate/forms.mjs`](../../delegate/forms.mjs) has eight. This is Form 2848:

```js
{
  id: '2848', number: 'Form 2848', name: 'Power of Attorney and Declaration of Representative',
  names: 'person',            // a person, or an organization the agency recognizes
  standing: true,             // only someone the IRS lists may be named
  designations: { /* attorney, CPA, enrolled agent, enrolled actuary, enrolled retirement plan agent */ },
  declares: true,             // the representative signs too
  records: true,              // nothing takes effect until the IRS records it
  signature: 'electronic',    // what the agency accepts: electronic, ink or notary
  acts: [ /* two always, three the person may add */ ],
  never: ['Cash a refund check, or send a refund to an account they control'],
  matters: [ /* income tax (1040), employment tax (941), civil penalty */ ],
  periods: { future: 3 },     // each year is named, none more than three ahead
  pending: 120,               // days a request waits
  replaces: 'matters',        // a new one ends earlier ones for the same matters and years
  keep: true,                 // unless the person keeps them (line 6)
}
```

| Template | Who can be named | Who signs | What a new one does to the old | Runs here |
| --- | --- | --- | --- | --- |
| IRS Form 2848 | Someone the IRS lists | Both | Ends earlier ones for the same matters and years, unless kept | Yes |
| IRS Form 8821 | Anyone verified | The person | The same | Yes |
| VA Form 21-22 | An organization VA recognizes | Both | Replaces whoever represented the person before | Yes |
| VA Form 21-22a | Someone VA lists | Both | The same | Yes |
| Colorado, multistate form | Anyone verified | The person | Ends earlier ones on the same form | Yes |
| Utah TC-737 | Anyone | Both, the taxpayer before a notary | Ends all earlier ones, unless kept | No: needs a notary |
| California FTB 3520-PIT | Anyone | The person, in ink | | No: needs ink |
| City of Anytown, an invented form | Anyone verified | The person | Nothing | Yes, with no record step |

Each template lists its sources and what it leaves out of the paper form. The larger gaps are under
[What this does not do](#what-this-does-not-do). The replacement rules are the agencies’ own: the IRS’s manual says
earlier authorizations are [revoked for the same matter and periods](https://www.irs.gov/node/25746) unless the
taxpayer keeps them, and VA’s regulation says [a new power of attorney revokes the existing one](https://www.ecfr.gov/current/title-38/chapter-I/part-14/subject-group-ECFRe2d861683c66a39/section-14.631).

## Who decides what

| Login.gov runs | The agency decides and keeps |
| --- | --- |
| Who the two people are, verified | Who may represent before it, and as what |
| The request, drawn from the template | What its form allows and forbids |
| Both signatures and when they were made | Whether to record the appointment, under its own reference |
| The one list a person sees, across agencies | Its own file of who acts for whom, which stays the legal record |
| Ending it at once, whoever ends it | Ending it for its own reasons |
| The list of clients a representative starts from | Showing, on every screen, who is acting for whom |
| A signed answer, each time, to “does this still stand?” | What the representative can then see and do in its systems |
| A log of the above | Everything in the person’s file, and its own log of what was done in it |

A representative’s licence is the plainest case. The IRS knows a professional by a CAF number and decides who has
authority to practice before it. Here the IRS tells Login.gov one thing, “list this person for Form 2848 as an enrolled
agent”, and can take it back. Login.gov never sees a licence or a CAF number.

## The same app, with a banner

Today a professional gets a second product. The IRS has an online account for taxpayers and
[a separate one for tax professionals](https://www.irs.gov/tax-professionals/tax-pro-account). A second product needs
its own list of clients, its own way to move between them and its own version of every screen, and every agency that
wants to serve representatives online has to build one.

It does not have to. The appointments are at Login.gov, so the list of a representative’s clients is a screen in the
Login.gov app. They choose a client there and go to the agency. What opens is the agency’s ordinary app, on that
person’s account, exactly as the person would see it, with one banner at the very top:

> **Dana Cruz** is acting for **Jordan Rivera**. Enrolled agent · Form 2848 · Income tax · 2025

That banner is the whole of the professional product, and it is true: one person is using another’s account, with
their permission, and everyone can see it. The agency builds no list of clients and no way to switch between them. Its
app for professionals comes attached to the app it already has.

Less to build is not nothing to build. The agency’s app has to do five things:

1. **Check the statement it is handed.** It is signed by Login.gov, addressed to this agency, good for two minutes and
   taken once.
2. **Show the banner on every screen,** with both names from its own records. Login.gov sends identifiers.
3. **Open only what the form covers.** The statement lists the acts, the matters and the years. Anything else in the
   account is there and cannot be opened. What the form never allows, such as sending a refund somewhere, is not
   offered at all.
4. **Write both names in its own log.** “Dana Cruz, acting for Jordan Rivera, opened income tax, 2025.”
5. **Ask again before each thing it opens.** If the person ended it a minute ago, the representative is signed out of
   the account in front of them.

One thing here can go badly wrong, so it is designed against. In the statement the subject is the person, and the one
who signed in is `act`. An agency that read `sub` and ignored `act` would take the representative for the person. So
this is never the token of an ordinary sign-in. It has its own type, and an agency receives one only after it has said
that it shows who is acting.

## Privacy by construction

The rules below are enforced by the shape of the API. [The service’s tests](../../delegate/delegate.test.mjs) check
each one.

**A request is choices from a form, and nothing else.** There is no field for a message. A request with a `note`,
`message`, `text` or similar field is refused. Every word a person reads comes from the agency’s reviewed template or
from Login.gov, so a request cannot carry “call this number to release your refund”.

**Nobody is looked up.** A representative cannot address a request to a name, an email or a Social Security number.
They get a code and hand it over themselves. The first verified person to enter it is the only one who can answer it.
The sender learns that it was opened and never by whom, until that person approves.

**An agency hears nothing until both have signed.** A request that is declined, cancelled or left to expire never
reaches it.

**The agency gets its own identifiers, never a name.** The statement names the two people by the identifiers that
agency already holds. The same two people are different identifiers at the next agency, so two agencies cannot join
their files on them.

**It takes the shape the standards give it.** The person is the subject, the one acting is `act`
([RFC 8693](https://www.rfc-editor.org/rfc/rfc8693)) and what they may do is `authorization_details`
([RFC 9396](https://www.rfc-editor.org/rfc/rfc9396)), signed with a key Login.gov publishes.

**What Login.gov would see and keep.**

| It sees | It never sees |
| --- | --- |
| That one person let another act at one agency, under which form | Anything in the person’s file at the agency |
| The acts, matters and years chosen | A licence number, a CAF number or a case number |
| Whom an agency lists, for which form and as what | Why the agency lists them, or why it stopped |
| When an agency asked whether an appointment stands | What the representative then did |
| The agency’s own reference, which must not identify the person | |

That is more than Login.gov knows today. “This person has someone representing them at the IRS on employment tax for
2023” is sensitive on its own. It is the first thing a privacy review should press on, and the choices could be sealed
so that only the two phones and the agency can read them, as [the notification service](../notifications/README.md)
seals a message. That is not built.

## The person’s controls

- **One list.** Everyone who acts for them and everyone they act for, at every agency.
- **Less than was asked.** They can take acts, matters and years out of a request. Adding takes a new request.
- **What it ends.** If approving would end someone else’s appointment, the request says whose, before they approve.
- **Each use.** Every time an agency asks whether an appointment stands, the person sees when and who was acting.
- **End it.** At once, for any of them. The representative can withdraw the same way.
- **“I wasn’t expecting this.”** On every request. It declines, and three of them stop that sender from asking anyone
  else until someone at Login.gov has looked.
- **The app is never the only way.** Every agency’s paper form still works.

## Against fraud

An appointment is worth stealing: it opens someone’s tax records. The Inspector General’s finding was that a forged
form could get through. The risk here is different, and it is someone being talked into approving.

- **Both people are verified.** Most of the paper forms ask only for a signature.
- **The agency lists the representative before they can ask.** On a form that needs it, a request cannot be started
  by someone the agency does not list, so a stranger cannot produce a request that says “Form 2848”.
- **The request says who is asking in Login.gov’s words:** the verified name and what the agency lists them as.
- **No words from the sender,** so no script and no link.
- **The agency records it,** and can refuse. Its reasons come from a short list so that a refusal carries no detail
  about the person.
- **It is checked at every use.** An appointment ended a minute ago fails the next check. So does a representative the
  agency has stopped listing.
- **What a form never allows stays never.** Form 2848 does not let a representative take a refund. No tick box here
  does either.
- **Limits.** Twenty-five requests waiting per sender, five wrong codes an hour.

## The API

[`openapi.yaml`](openapi.yaml) is the full description. An agency signs each call with the key registered for its
Login.gov integration, the [`private_key_jwt`](https://developers.login.gov/oidc/getting-started/) pattern its sign-in
already uses.

| An agency | |
| --- | --- |
| `PUT /v1/standing/{sub}` | List a representative for its forms, or stop. |
| `GET /v1/appointments?state=pending` | What two people have signed and it has not yet recorded, each with the signed statement. |
| `POST /v1/appointments/{id}/record` | Record it, under its own reference. |
| `POST /v1/appointments/{id}/refuse` | Refuse, with a reason from the list. |
| `POST /v1/appointments/{id}/acting` | Ask whether it stands now, for a representative who has signed in. Returns a statement good for two minutes. |
| `POST /v1/appointments/{id}/end` | End it for its own reasons. |
| `GET /v1/audit` | Its own entries in the log. |
| `GET /v1/forms`, `GET /v1/keys` | The templates, and the key that signs statements. Public. |

| The app, for the person holding the phone | |
| --- | --- |
| `POST /v1/requests` | Start, as the representative or as the person. Returns the code. |
| `POST /v1/requests/open` | Enter a code. |
| `POST /v1/requests/{id}/approve`, `/accept`, `/decline`, `/report` | Answer. |
| `GET /v1/me/appointments`, `DELETE /v1/me/appointments/{id}` | The one list, and ending one. |
| `POST /v1/me/appointments/{id}/visit` | Go to the agency for a client. Returns the statement its app opens with. |

An agency whose form has `records: false` writes no code to take part in the signing: an appointment is live when both
have signed, and the invented city shows that case. Its app still has to read the statement a representative arrives
with. In this sketch the statement is handed over in the address of the page. In the real thing it would be the
sign-in itself, with the same claims in the token the agency asked Login.gov for.

## States, and what stops them

A state’s form fits a template as well as a federal one. What differs is the signature the state will take. Of the
three state tax agencies I read, none would accept this today on its own form: California and New York want ink, and
Utah has required a notary since June 2026, which is why it stopped taking the IRS’s Form 2848. Colorado takes the
multistate form with an electronic signature, so that is the state template that runs here.

The service does not pretend otherwise. A template says what signature its agency accepts, and a request on a form
that needs ink or a notary is refused with that reason.

This is a rule to change, not software to write. A notary’s job on Utah’s form is to confirm who signed. Two people
verified by Login.gov, each approving on their own phone, do that job another way, and Utah already takes electronic
notarization. Whether that would count is Utah’s to say, and then each state’s.

## What this does not do

- **Businesses.** The IRS’s online route is for individual taxpayers. A business needs someone with authority to sign
  for it, which is its own appointment. That is the case most worth building next and it is not here.
- **A firm’s staff.** An organization here is one VA recognizes, and VA says who belongs to it. A tax firm adding and
  removing its own staff is not built.
- **Family and employees.** Form 2848 also lets a family member, an officer or a full-time employee represent, with
  no licence. This sketch follows the IRS’s online route, which does not.
- **Guardians, fiduciaries and payees.** Acting for someone who cannot consent starts from a court or an agency’s
  decision, not from their approval.
- **Children.** The Family card in the app is a different relationship, with different proof.
- **Part of an old appointment.** A new Form 2848 ends an earlier one whole if they share a matter and a year. The
  IRS would end only the overlap.
- **Copies of notices to the representative,** which several forms offer.

## Costs and risks

- **A central record of who represents whom.** See above. It is the price of one list.
- **One place to attack.** A flaw here would open files at every agency at once. The agency’s own record and its
  check at every use are the second lock, and an agency can stop trusting the first without losing its file.
- **A shared service can be switched off.** GSA [closed Notify.gov in June 2025](https://beta.notify.gov/). An agency
  that gives up its own approval screen needs to know this one will be there. Being part of sign-in, which the agency
  already depends on, is the best answer I have, with the code public so an agency could run it.
- **An agency that wants to own this.** It still owns the list, the form, the record and every decision. What it stops
  owning is a consent screen.
- **Approval by habit.** If people get many requests they will stop reading them. The limits and the report button
  are the defence, and this needs testing with people before anything else.
- **People without a smartphone** gain nothing and lose nothing. Paper stays.

## Open questions

These are questions, not conclusions. I am not a lawyer and none of this has been reviewed by one.

- **Is an approval here a signature the IRS can accept?** The IRS already takes a checkbox in its own account as the
  signature on these requests, and [section 2302 of the Taxpayer First Act asked it for standards for electronic
  signatures on these authorizations](https://www.oversight.gov/sites/default/files/oig-reports/202040067fr.pdf).
  Does an approval made at Login.gov, and attested to the IRS, meet them?
- **Section 6103.** [Return information is confidential](https://www.govinfo.gov/link/uscode/26/6103). The
  appointment is made by the taxpayer before the IRS has it. Does that make it the taxpayer’s to give Login.gov? Is
  the IRS’s answer, that it recorded or refused, return information in Login.gov’s hands? Is its list of who may
  practice before it?
- **VA.** [38 CFR 14.631](https://www.ecfr.gov/current/title-38/chapter-I/part-14/subject-group-ECFRe2d861683c66a39/section-14.631)
  requires a power of attorney executed on VA’s forms. Is a statement of what was chosen from the form, signed by both
  and by Login.gov, an execution of it?
- **Privacy Act.** Login.gov’s records are covered by [a system of records notice, GSA/TTS-1](https://www.federalregister.gov/documents/2024/05/13/2024-10404/privacy-act-of-1974-system-of-records).
  A record that one person represents another is a new category. Whose record is an appointment: the agency’s,
  Login.gov’s, or both?
- **States.** Which state laws require ink or a notary by statute, and which only by the agency’s practice?
- **Who reviews a template,** and what happens to appointments made under one when the form is revised?
- **Death and incapacity.** An appointment like these generally ends when the person dies. Login.gov does not know
  that. The agency does, and can end it, but that is one agency at a time.
- **Should the choices be sealed** so Login.gov cannot read them? It would then be unable to show the one list on a
  new phone.
- **Should Login.gov tell the person at each use,** with a notification, or only show it in the list?

## What is real and what is acted

| | |
| --- | --- |
| **Real, end to end** | The service and every rule above, with tests. The statements are signed and checked. The four pages run the whole story in a browser against it: ask, approve, record, go to the agency for a client, be signed out when the person ends it. |
| **Real, with nothing running** | [On the static site](https://slavingia.github.io/gsa/delegate/) there is no service, so each page runs the same service inside itself. Its state and its keys are kept in that browser and go nowhere. The statements are still signed and checked, with the browser’s own cryptography. |
| **Acted** | Signing in. The pages pick one of seven invented people, where the app would have a Login.gov session and a face check. The agencies are invented integrations with keys made on first run, and their “own records” are a list of the same invented people. The agency’s own app is a sample account with nothing behind it. A representative arrives there with a statement in the address, where a real one would arrive by signing in. |
| **Written from public sources, checked by no agency** | The eight templates. Each names its sources and what it leaves out. |
| **Not built** | The screens in the Login.gov app and in any agency’s real app. Anything that survives a restart of the service. Templates as something an agency submits and a person reviews. Arriving at an agency by signing in, with the statement in the token. Notifications. More than one language. An agency actually receiving any of this. |

### Run it

Open [slavingia.github.io/gsa/delegate/](https://slavingia.github.io/gsa/delegate/) on a phone, or run the service:

```sh
node delegate/server.mjs          # then open http://127.0.0.1:8794/
(cd delegate && node --test)      # the rules
```

The first page is a representative’s. Ask as Dana Cruz under Form 2848 and a code appears. The second page is the
person’s: use the code as Jordan Rivera, take a year out and approve. The third is the IRS’s desk: record it. Back on
the first page Jordan is now under Your clients. Go to the IRS for Jordan, and the fourth page opens: Jordan’s account
with the banner on top and one year that opens. On the second page, see that it was used, end it, and watch the fourth
page sign Dana out. Then try Utah’s form on the first page.

The pages are the same files either way. Served by `server.mjs` they talk to it, and its keys are made on first run
in `delegate/.data/`, which is ignored by git. On a static host they find no service and start one in the page.
