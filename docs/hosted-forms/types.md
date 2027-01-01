# A form from nothing but its types

An agency gives the type of the record it wants. America turns it into a form, fills in what the wallet knows, asks the
rest, and sends back a record of exactly that type. It is a concept by Sahil Lavingia, not an official Login.gov or GSA
product. VA, the IRS, Utah and GSA have not asked for it, reviewed it or agreed to it. It builds on
[a state's own form](README.md), which was written by hand.

To see it: open [a VA form from its types](../../prototype/?start=types), edit the type if you like, and press
**Browser harness: see Jordan's side**. There are eight more:

- [VA's health care application](../../prototype/?start=types-long), which is the long one
- [the IRS's identity theft affidavit](../../prototype/?start=types-irs)
- [the IRS's payment plan request](../../prototype/?start=types-plan), which does sums and needs a spouse to sign
- [Utah's weekly claim](../../prototype/?start=types-utah)
- [an EIN application](../../prototype/?start=types-ein), IRS Form SS-4
- [an 83(b) election](../../prototype/?start=types-83b), IRS Form 15620, with the math and the 30-day deadline
- [Utah's SNAP application](../../prototype/?start=types-snap), in English or Spanish
- [VA's caregiver application](../../prototype/?start=types-caregiver), which two people fill in
- [an EIN application](../../prototype/?start=types-ein), IRS Form SS-4
- [an 83(b) election](../../prototype/?start=types-83b), IRS Form 15620, with the math and the 30-day deadline
- [Utah's SNAP application](../../prototype/?start=types-snap), in English or Spanish
- [VA's caregiver application](../../prototype/?start=types-caregiver), which two people fill in
- [an EIN application](../../prototype/?start=types-ein), IRS Form SS-4
- [an 83(b) election](../../prototype/?start=types-83b), IRS Form 15620, with the math and the 30-day deadline
- [Utah's SNAP application](../../prototype/?start=types-snap), in English or Spanish
- [VA's caregiver application](../../prototype/?start=types-caregiver), which two people fill in
- [an EIN application](../../prototype/?start=types-ein), IRS Form SS-4
- [an 83(b) election](../../prototype/?start=types-83b), IRS Form 15620, with the math and the 30-day deadline
- [Utah's SNAP application](../../prototype/?start=types-snap), in English or Spanish
- [VA's caregiver application](../../prototype/?start=types-caregiver), which two people fill in

```ts
type IntentToFile = {
  veteranName: FullName;
  dateOfBirth: BirthDate;
  mailingAddress: MailingAddress;
  filedBefore: boolean;
  benefits: ('Compensation' | 'Pension')[];
  electronicMail: boolean;
};
```

## What each type becomes

| Type | In America |
| --- | --- |
| `FullName`, `BirthDate`, `MailingAddress`, `SpouseName`, `MarriageDate`, `ServiceBranch`, `DischargeType` | Filled in from the wallet, with its source. Asked if the wallet doesn't have it |
| `SocialSecurityNumber` | Goes with the verified identity. Never typed or shown, and nothing sends one in this prototype |
| `boolean` | Yes or no |
| `'A' \| 'B'` | One choice |
| `('A' \| 'B')[]` | One or more choices |
| `false \| { … }` | Yes or no. A yes asks what is inside |
| `{ status: 'A'; … } \| { status: 'B'; … }` | One choice, and each answer asks its own questions. They can nest |
| `{ … }` | A section |
| `{ … }[]`, `string[]` | A list a person adds to and removes from. Children the wallet knows are already in it |
| `string`, `LongText`, `PersonName`, `Address`, `Email`, `Phone`, `Date`, `Month`, `Year`, `Dollars`, `number` | Typed, and kept only once it is what the type asks for |
| `Time`, `EIN` | Typed, the same way |
| `State` | One choice. Typing narrows the list |
| `true` | The person has to agree |
| `PersonSSN`, `BankAccount` | Sealed and masked. Here only a made-up sample can go in, with no box to type in |
| `Photo` | A picture |
| `Time`, `EIN` | Typed, the same way |
| `State` | One choice. Typing narrows the list |
| `true` | The person has to agree |
| `PersonSSN`, `BankAccount` | Sealed and masked. Here only a made-up sample can go in, with no box to type in |
| `Photo` | A picture |
| `Time`, `EIN` | Typed, the same way |
| `State` | One choice. Typing narrows the list |
| `true` | The person has to agree |
| `PersonSSN`, `BankAccount` | Sealed and masked. Here only a made-up sample can go in, with no box to type in |
| `Photo` | A picture |
| `Time`, `EIN` | Typed, the same way |
| `State` | One choice. Typing narrows the list |
| `true` | The person has to agree |
| `PersonSSN`, `BankAccount` | Sealed and masked. Here only a made-up sample can go in, with no box to type in |
| `Photo` | A picture |
| `Document` | A file, or a record from the wallet when `@record` names one |
| `name?:` | Can be left out |
| Another type in the same text | Used where it is named. The first type is the form |
| Any other field named for a Social Security number, a password, a PIN or a bank account number | Refused, with the line and the reason |
| Anything else | Refused, with the line and the reason |

Every typed question offers a sample answer and says not to type real details, because this is a prototype.

The type is read, never run. [`types.ts`](../../expo/src/hosted/types.ts) is the reader.

## Two ways to fill it in

**Ask me** goes one question at a time, like a chat. **Whole form** shows everything at once. They hold the same answers,
so a person can switch in the middle, and both end at one review. Nothing is sent before the review and Face ID.

The chat is rules, not a language model. It asks what the type says and cannot reword, explain or give advice.

## What types cannot say

Types are enough to make a form that works. They are not enough for every form an agency runs. What is missing goes in a
comment in the same type, so it is still one thing to hand over:

| Missing | Where it goes | Without it |
| --- | --- | --- |
| The question's wording | A comment on the field | The field's name: “Filed before?” |
| What the person swears to | `@sign` | “I checked these answers and I'm sending them.” That is not a sworn statement |
| The form's number and OMB number | `@form`, `@omb` | Not shown. A federal form [has to show a valid OMB number](https://www.ecfr.gov/current/title-5/chapter-III/subchapter-B/part-1320) |
| What the form leaves out | `@without` | Not said |
| What to call one item in a list, and how many | `@each`, `@min`, `@max` | “Child 1”, and up to the reader's own limit |
| Sums, rules across answers, and questions that come and go | `@compute`, `@rule`, `@when` | Sums are asked, and nothing is checked against anything else |
| A second signer, ink, a notary or a visit | `@signer`, `@finish` | One person signs, and it is sent |
| Notices and deadlines | `@notice`, `@due` | Not shown |

[The form schema](schema.md) is all of this as one published format, with what it still can't do.

One more thing is needed, once for each agency and not for each form: its public key. America looks the key up by which app
asked, never from what the app sent.

## Rules the tests hold

[`types.test.ts`](../../expo/src/hosted/types.test.ts):

- With every comment taken out, the same type still makes a form with the same fields.
- A question inside a yes is asked only after the yes, and a changed answer leaves nothing behind.
- A record with a field missing, added or of the wrong type is refused on the agency's side.
- Only the agency's key opens it, and only for the exact type that was published.
- What cannot be a question is refused in words, with its line.
- Utah's type asks what its hand-written weekly claim asks.
- A long form works with sections, branches, repeating people, dates, money and a document, with a full wallet and an
  empty one.
- The IRS form works for each answer to who it is for.
- A document has to be the one the signed record names, by its SHA-256.
- VA's and the IRS's private keys are not in America's code or its built files.

## What is real and what is not

- **Real:** reading the type, making the form, checking the record, the sealing and the opening, in the browser.
- **Acted:** all three agencies' pages, the face check, and the way a form travels: one app hands it to the other. The private
  keys are samples in this public repository.
- **Not built:** a reply or a decision for these forms, a tie between the record and the verified person, and publishing a form anywhere. The signed words are sealed with the record under a key made for that
  one sending. Nobody has said that counts as a legal signature.
- **Not tried:** a phone, or a screen reader. Nobody outside has reviewed the cryptography.

## Sources

Read January 1, 2027, through a tool that turns a page into text.

- [VA Form 21-0966](https://www.vba.va.gov/pubs/forms/vba-21-0966-are.pdf), May 2026: the questions, OMB number 2900-0826
  and the declaration. The declaration's first sentence is the form's own. The rest is shortened here, and so are the
  questions. The sample is for a veteran filing for themself, and leaves out the Social Security, VA file and service
  numbers, phone, email, survivors' benefits and a representative's name. VA also
  [takes this form online](https://www.va.gov/forms/21-0966/).
- [Utah's Claimant Guide](https://jobs.utah.gov/ui/jobseeker/ClaimantGuide.pdf), through the questions already in
  [the weekly claim](README.md). Utah's own certification was not found on a public page, so the sample has no `@sign`.
- [VA Form 10-10EZ](https://www.va.gov/find-forms/about-form-10-10ez/), February 2025, OMB number 2900-0091, read from
  [a public copy](https://www.augusta.edu/gawarveterans/documents/vaform1010ezfeb2025.pdf). Some questions are shortened,
  what you sign is a summary, and what is left out is listed in the type. The paper form asks for a signature in ink. VA
  also takes the application online.
- [IRS Form 14039](https://www.irs.gov/pub/irs-pdf/f14039.pdf), February 2026, OMB number 1545-2139. The questions are
  shortened. The signed words are the form's penalty of perjury statement. The IRS already takes this form online, by fax
  and by mail, and its online form takes no attachments.
- [IRS Form 9465](https://www.irs.gov/pub/irs-pdf/f9465.pdf), December 2026, OMB number 1545-0074. The questions and the
  signed words are shortened. The sums are its lines 7 and 9, and a blank monthly payment is what is left over 72 months.
  Both people sign for a joint return.
