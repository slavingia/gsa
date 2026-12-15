# One form format for every agency

A design, by Sahil Lavingia, for a form format that an agency publishes and the Login.gov app draws. It is a
concept. Nobody at GSA, Login.gov, the National Park Service, Social Security, Utah or any other agency has seen it,
asked for it or agreed to it. Every person, form, control number and answer in it is invented.

It is built far enough to run. [`expo/src/forms/`](../../expo/src/forms/) holds the format's checker, the code that
signs and seals a submission, three published forms and the component that draws them.
[`examples/agency-forms/`](../../examples/agency-forms/) is what an agency would run to receive one.
[What is real and what is acted](#what-is-real-and-what-is-acted) says exactly how far.

## The idea

A federal form is a list of questions, a notice the law requires, and a signature. Today each agency turns its list
into its own web pages, and almost none of them into a phone app. The person retypes their name, their address and
their date of birth into every one.

If the Login.gov app is on the person's phone, an agency does not need pages at all:

1. The agency publishes the form as one JSON file: the questions, the rules between them, the notice and where
   answers go.
2. The app draws it, one small step at a time, in the same design as every other agency's form.
3. Where a question asks for something the person has already proved, the app offers to fill it in. Each one has
   its own switch.
4. The person reviews everything, signs with Face ID, and the phone seals the answers to the agency's key and
   sends them to the agency's own address.
5. The agency sends back a signed receipt, which the phone checks and keeps.

The agency builds no mobile form, no account system and no address lookup. Login.gov draws the questions and never
sees the answers.

## What exists

I read each of these on December 15, 2026 before writing the format, and built on them where I could.

- **The law asks for this.** The 21st Century Integrated Digital Experience Act
  ([Public Law 115-336](https://www.govinfo.gov/content/pkg/PLAW-115publ336/html/PLAW-115publ336.htm)) says in
  section 4(c) that each agency shall ensure that "any paper based form that is related to serving the public is
  made available in a digital format that meets the requirements described in section 3(a)", within two years of
  enactment. Section 3(a) lists those requirements, among them that a web-based form is accessible under section
  508, "has a consistent appearance" and "is fully functional and usable on common mobile devices".
- **The notice every form carries.** [5 CFR 1320.8(b)(3)](https://www.ecfr.gov/current/title-5/chapter-III/subchapter-B/part-1320)
  requires an agency to tell the people it asks: why the information is collected, how it will be used, an
  estimate of the burden with a request for comments on it, whether a response is voluntary, required to obtain or
  retain a benefit, or mandatory, and that a person is not required to respond unless the collection displays a
  currently valid OMB control number. The format has a field for each of these, and the checker refuses a form
  without them.
- **JSON Schema with a separate layout.** [JSON Forms](https://jsonforms.io/docs/uischema/rules) and
  [react-jsonschema-form](https://rjsf-team.github.io/react-jsonschema-form/docs/api-reference/uiSchema/) both
  describe the data with JSON Schema and the layout in a second document. JSON Forms attaches a rule to a layout
  element: an effect (`SHOW`, `HIDE`, `ENABLE`, `DISABLE`) and a condition made of a `scope` and a JSON Schema the
  value at that scope must match. This format uses the same shape for its rules.
- **The U.S. Web Design System's form patterns.** [Complete a complex form](https://designsystem.digital.gov/patterns/complete-a-complex-form/)
  asks a form to let people progress easily through its questions and to "review and keep a copy of the answers
  they've provided". The steps, the review and the receipt here follow that.
- **Earlier shared form systems.** The [U.S. Forms System](https://github.com/usds/us-forms-system) built React
  forms from JSON Schema and the design system. [GSA's 10x Forms Platform](https://github.com/GSA-TTS/forms) let
  program staff build guided forms without code; the README of its [continuation](https://github.com/flexion/forms)
  says GSA stopped funding it in May 2025. In the United Kingdom, [GOV.UK Forms](https://www.forms.service.gov.uk/)
  lets a department build an accessible form without technical knowledge and says 96 organisations use it. Each of
  these draws web pages. None fills in what an identity provider has already proved, and none runs in an app the
  person already has.

I could not open the Department of Veterans Affairs' `vets-json-schema` repository on that day, so nothing here
relies on it.

## The format

A form is one JSON document with the format name `login-form/1`. The three in
[`published/`](../../expo/src/forms/published/) are complete examples.

| Part | What it holds |
| --- | --- |
| `id`, `version` | `agency.form-name`, and the date this version took effect |
| `agency` | Its id, its name and its `.gov` or `.mil` domain |
| `languages` | The languages every string in the form is written in, English first |
| `title`, `summary` | What the form is, in a line each |
| `notice` | The Paperwork Reduction Act notice: `omb`, `expires`, `minutes`, `response` (`voluntary`, `benefit` or `mandatory`), `authority`, `purpose`, `use`, `comments`, and an optional `privacy` statement |
| `otherWays` | How to do the same thing without the app. At least one. |
| `data` | A JSON Schema object: one property for each answer, and which are required |
| `pages` | The steps. Each has a `title`, `help` in plain language, and up to four `elements` |
| `sign` | The statement the person signs |
| `submit` | The https address answers go to, on the agency's own domain, and the agency's two public keys |

### Questions

Each element points at one property of `data` with a `scope` such as `#/properties/nights`, and names a control.

| Control | Holds | Drawn as |
| --- | --- | --- |
| `radio` | a string with an `enum` | one choice from a list |
| `checkboxes` | an array whose items have an `enum` | any number from a list |
| `yesno` | a boolean | Yes or No |
| `stepper` | an integer with a `minimum` and `maximum` | a number with a button either side |
| `date` | a string with `format: date` | a day, between `earliest` and `latest` days from today |
| `text` | a string with a `maxLength` of 500 or less | one typed line |
| `proved` | a string | a value from the wallet, with a switch |

The format reads a small, fixed part of JSON Schema: `type`, `enum`, `const`, `minimum`, `maximum`, `minLength`,
`maxLength`, `pattern`, `format: date`, `items`, `minItems`, `maxItems` and `uniqueItems`. A property that uses any
other keyword is refused, so nothing in a form is silently ignored.

### Questions that depend on an answer

An element or a whole page can carry a rule, in JSON Forms' shape:

```json
"rule": { "effect": "SHOW", "condition": { "scope": "#/properties/animals", "schema": { "const": true } } }
```

It differs from JSON Forms in three ways, each on purpose. Only `SHOW` and `HIDE` exist. A question that has not
been answered never meets a condition, where JSON Forms treats it as met unless told otherwise. And a rule may only
look back at an earlier question, so a step never changes under the person after they have left it.

`required` in `data` means required when asked. An answer to a hidden question is dropped on the phone before
signing, and the agency refuses a submission that contains one.

### Filled in from what is already proved

A `proved` element names one attribute:

```json
{ "scope": "#/properties/name", "control": "proved", "label": "Trip leader",
  "fill": { "attribute": "name" }, "why": "The permit is issued in this name." }
```

The attributes are a short list Login.gov would keep (`ATTRIBUTES` in
[`schema.mjs`](../../expo/src/forms/schema.mjs)): legal name, date of birth, home address, a match to the person's
Social Security record, an identity document, a driver's license number and veteran status. `fill` can also name
the issuer it needs, such as a Utah license.

- Each one has its own switch. A required one starts on, an optional one starts off, and the value is not shown
  for an optional one until the person turns it on.
- `why` is required, and is shown beside the switch: the agency says what it needs the value for.
- A `proved` answer cannot be typed. If the person turns a required one off, the step says the agency needs it and
  points to the other ways. If the wallet does not hold a required attribute, the form says so before the first
  step, lists the other ways and offers no Start.
- Each answer travels with its origin, `proved:<attribute>` or `answered`, so the agency knows which values it does
  not have to check itself.

### What a form may not ask

The checker refuses a `text` question whose name, label or hint asks for a Social Security number, a password, a
sign-in code, a card number or a bank account number. A form that needs to find someone's record asks for the
`ssn.record` attribute instead: Login.gov vouches for the match and the number is never typed, shown or sent.

### Help an assistant can use

Every page carries `help`: a few plain sentences about what the step is for, what is optional and what happens if
it is skipped. The app shows it under **Help with this step**. It is also written so that an assistant can answer a
question about the step from the form's own words, without guessing at an agency's rules.

### Languages

A string is either plain text or an object with one entry per language. The checker refuses a form that lists a
language and leaves any string out of it. [`address-change.json`](../../expo/src/forms/published/address-change.json)
is written in English and Spanish. The app draws English only for now, because its own buttons are English only;
drawing a form half in one language would be worse than not offering it.

### Versions

`version` is a date. The phone signs the form's id, its version and a SHA-256 digest of the published questions
with the answers. The agency refuses a submission whose digest is not the one it published, so nobody can be shown
one question and have their answer filed under another. A changed form is a new version. A draft begun under an old
version should start again; with one version of each form here, that is not built.

## Signing, sealing and the receipt

On **Sign and send** the phone checks the person's face and then:

1. Drops answers to questions that are no longer asked, and builds a statement: the form, its version and digest,
   the answers, the origin of each, the sentence being signed, the time and a pairwise identifier for the person.
2. Signs the statement with a key that stays on the phone (ECDSA P-256).
3. Seals the signed statement to the agency's public key (ECDH P-256, HKDF-SHA-256, AES-256-GCM), with the form's
   id and version bound in.
4. Posts the sealed envelope to `submit.url`.

The agency opens it, checks the signature, the digest, the time and every answer against `data` and the rules, and
refuses a second copy of the same statement. It replies with a receipt: the form, a digest of the statement, a
confirmation number and the time, signed with its receipt key. The phone checks that signature and that the digest
is of what it sent, and only then shows **Sent**.

## What Login.gov can and cannot read

- It reads the form, which is public, and checks it before listing it.
- It knows which attributes the person holds, because it proved them.
- It does not see answers. They are sealed on the phone to the agency's key and go to the agency's address.
- It does not see the receipt.
- In this design it would know that a form was opened, if the phone fetched the form from Login.gov each time.
  Shipping the catalogue to every phone avoids that, at the cost of slower updates. That is an open question.

## Drafts

A draft lives on the phone. Leaving a form keeps the step and the answers, and the list shows **Draft on this
phone**. Values from the wallet are not copied into a draft: they are read again when the form is reopened, so a
draft never holds an old address. Nothing about a draft is sent anywhere.

## Publishing, and how Login.gov checks a form

An agency would publish its form on its own domain and register it, as it registers a sign-in integration today.
`check()` in [`schema.mjs`](../../expo/src/forms/schema.mjs) is the gate, and it is the same code the app and the
example endpoint run. It refuses a form that:

- has no control number, an expired one, or any part of the notice missing
- names no way to do the same thing without the app
- asks a person to type a secret, or types a `text` answer with no length limit
- asks for an attribute Login.gov does not prove, or gives no reason for one
- has a question on no step, on two steps, or behind a rule about a later question
- sends answers anywhere but an https address on the agency's own `.gov` or `.mil` domain
- lists a language and leaves a string out of it
- has more than twelve steps, or more than four questions on one

## Accessibility

Every agency's form gets the same controls, so they are made accessible once. Each question is a heading with its
hint and its error beside it. Choices are a named radio group with one tab stop. Errors are announced, say what to
do, and never disable the button. The review lists every answer with a **Change** link to its step. Text follows
the phone's size setting. Nothing depends on colour alone.

## Inside a conversation

The component that draws a form, `FormFlow` in [`flow.tsx`](../../expo/src/forms/flow.tsx), does not know what
screen it is on. It takes a form, the attributes the wallet holds, a draft, and callbacks for a changed draft, a
sent form, done and cancelled. It hands back a title, a line of guidance, a body, its buttons and an overlay, and a
`frame` decides where they go. The app's own route puts them in a wallet screen. Without a frame they stack in
place, which is how a chat would host a form: as one message that carries the step, then **Review your
information**, then the receipt.

Pass `onAsk` and **Ask about this step** appears under the help. It is called with the form's id, the step's
title and its `help`, so whatever is hosting the form can answer in its own words. With no `onAsk` the link is left
out, so there is never a button with nothing behind it.

## What is deliberately not built

- **Proof that travels.** An origin of `proved:name` is the phone's word. In the design each proved value would
  come with a statement signed by Login.gov and bound to the submission. Here the endpoint trusts the origin.
- **A key the phone cannot give away.** The signing key is made in the browser for one visit. A real one would
  live in the phone's secure hardware, and Login.gov would vouch for it to the agency.
- **A catalogue.** The three forms ship in the app. There is no registry, no review queue and no way for an agency
  to publish.
- **Attachments, tables and repeated groups.** A form that needs a photo, a list of dependants or a schedule cannot
  be written in version 1.
- **Payment.** A form with a fee would hand off to Pay.gov; nothing here does.
- **A language switch**, as above.
- **Saving a draft across phones.** A draft never leaves the phone it was started on.
- **Anything an agency fills in for the person.** The format only carries questions a person answers and facts
  they choose to share.

## Open questions

- Whether a Face ID signature on a phone meets each agency's signature requirement is for that agency's counsel.
  Nothing here claims it does.
- A form rendered by Login.gov is still the agency's collection of information. Who displays the control number is
  clear. Who answers for an error in how a question was drawn is not.
- A `text` question can still be worded to draw out something sensitive. The checker's word list is a floor, and a
  person reviewing each form is still needed.
- Whether agencies would accept an origin of `proved:` in place of their own check, and for which attributes.

## What is real and what is acted

| Real | Acted |
| --- | --- |
| The checker, and the three forms passing it | The three agencies. None of them published these forms. |
| Drawing any form that passes the checker, with rules, errors, drafts and review | The control numbers, which are placeholders in OMB's format |
| The signature, the seal, the digest and the receipt check, with Web Crypto | Face ID, which passes by itself |
| The example endpoint opening a sealed form, checking it and signing a receipt | On the public page, the agency: no service runs there, so the app plays the agency's side with the same code |
| The app sending to that endpoint when opened with `?forms=<its address>` | Values "from your wallet", which are the sample person's |

### Run it

```sh
cd expo
npm test                                   # the format, the crypto and the endpoint are among these
node ../examples/agency-forms/receive.mjs  # an invented agency, on 127.0.0.1:4470
npm run web                                # then open ?start=forms&forms=http://127.0.0.1:4470
```

`GET /received/<form id>` on the endpoint lists what it opened, to show that it could read what the phone sealed.
