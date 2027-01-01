# The form schema

[Types make a form](types.md), but types alone can't hold every government form. They say what shape an answer has. They
can't say that line 9 is line 7 minus line 8, that a spouse signs too, or that at least one of three boxes has to be yes.
This adds those things and publishes the whole format, version 1, at
[slavingia.github.io/gsa/schema](https://slavingia.github.io/gsa/schema/).

It is a personal design concept by Sahil Lavingia. It is not an official GSA or Login.gov schema, and no agency has
reviewed or adopted it.

## Three ways to write one form

| | For | Example |
| --- | --- | --- |
| Only types | A working form with nothing else to write | [`irs-9465.ts`](../../schema/examples/irs-9465.ts) with its comments taken out |
| Types with rules in comments | A person writing a form | [`irs-9465.ts`](../../schema/examples/irs-9465.ts) |
| JSON | Another program, in any language | [`irs-9465.json`](../../schema/examples/irs-9465.json) |

The last two are the same form. The tests turn each sample into JSON and back and compare them. Everything that reads and
checks a form is TypeScript, and so is the rule language: it is a small part of TypeScript's own expressions.

What is in [`schema/`](../../schema):

- `form.v1.json` is a JSON Schema (draft-07) for the JSON form.
- `facts.v1.json` lists the facts a form can ask America for, and the kinds of typed answer.
- `form.d.ts` declares the same names, so an editor checks a form as it is written.
- `coverage.json` lists the most-filed forms, how often each is filed, and whether it is written here.
- `examples/` has 24 forms. Each comes as types, as JSON, and as a JSON Schema for the record the agency gets.

`npm run schema` in `expo/` writes them all except the page, and a test fails if they are out of date.

## What a comment can say

On the form:

| Tag | Means |
| --- | --- |
| `@form`, `@omb`, `@notice`, `@due`, `@without` | The form's number, its OMB number, notices, the deadline, and what it leaves out |
| `@sign` | The words a person signs |
| `@signer Spouse: joint.spouse when joint` | Someone else signs, who they are, and when |
| `@signer Shareholder: shareholders.name` | Everyone on a list signs |
| `@table single 0 0.10, 12400 0.12` | Rows for `lookup` and `marginal`: where each starts, and its value |
| `@fee card === 'Both' ? 160 : 130: U.S. Department of State` | What the agency charges. It is shown, and America never takes it |
| `@es Date of birth = Fecha de nacimiento` | The form's words in another language. Also `zh`, `vi`, `ko`, `tl`, `ru`, `fr`, `ht` and `pt` |
| `@signer Shareholder: shareholders.name` | Everyone on a list signs |
| `@table single 0 0.10, 12400 0.12` | Rows for `lookup` and `marginal`: where each starts, and its value |
| `@fee card === 'Both' ? 160 : 130: U.S. Department of State` | What the agency charges. It is shown, and America never takes it |
| `@es Date of birth = Fecha de nacimiento` | The form's words in another language. Also `zh`, `vi`, `ko`, `tl`, `ru`, `fr`, `ht` and `pt` |
| `@signer Shareholder: shareholders.name` | Everyone on a list signs |
| `@table single 0 0.10, 12400 0.12` | Rows for `lookup` and `marginal`: where each starts, and its value |
| `@fee card === 'Both' ? 160 : 130: U.S. Department of State` | What the agency charges. It is shown, and America never takes it |
| `@es Date of birth = Fecha de nacimiento` | The form's words in another language. Also `zh`, `vi`, `ko`, `tl`, `ru`, `fr`, `ht` and `pt` |
| `@signer Shareholder: shareholders.name` | Everyone on a list signs |
| `@table single 0 0.10, 12400 0.12` | Rows for `lookup` and `marginal`: where each starts, and its value |
| `@fee card === 'Both' ? 160 : 130: U.S. Department of State` | What the agency charges. It is shown, and America never takes it |
| `@es Date of birth = Fecha de nacimiento` | The form's words in another language. Also `zh`, `vi`, `ko`, `tl`, `ru`, `fr`, `ht` and `pt` |
| `@finish sealed`, `ink`, `notary` or `in-person` | How it ends. Only `sealed` is sent from the phone |
| `@rule` | Has to be true before it can go (see below) |

On a question:

| Tag | Means |
| --- | --- |
| `@help` | A line under it |
| `@when pay > 1000` | Asked only when this is true |
| `@compute onReturn + otherBalances` | Worked out, shown and never asked |
| `@rule payment <= total: The payment can't be more than you owe.` | Has to be true, and what to say when it isn't |
| `@by Employer` | Someone else's part. One of the signers fills it in, on their own turn |
| `@by Employer` | Someone else's part. One of the signers fills it in, on their own turn |
| `@by Employer` | Someone else's part. One of the signers fills it in, on their own turn |
| `@by Employer` | Someone else's part. One of the signers fills it in, on their own turn |
| `@sample`, `@min`, `@max`, `@each`, `@record` | As in [the types](types.md) |

A tag the reader doesn't know is refused, so a misspelled rule can't be quietly skipped.

## The rule language

```
|| && !   === !== < <= > >=   + - * /   test ? a : b   ( )
12.5   'text'   true   false   today   a.name.in.the.form
min max round floor ceil       years(from, to) days(from, to) year(date) due(date, days)
lookup(table, n)   marginal(table, n)
has(x)   includes(choices, 'A')
sum(list.x)   count(list)   any(list.x)   every(list.x)
```

- **Names** are looked up from where the rule is, then outward. Inside a list, a rule sees its own item.
- **Kinds are checked when the form is read.** Comparing a date with a number, or a choice with an answer it doesn't
  offer, is refused with the line.
- **An answer not given yet makes what depends on it unknown**, not false. `a && b` is still false once either one is.
- **A question that doesn't apply or was left out** counts as nothing in a sum and makes a comparison false, except
  `!==`. Ask with `has(x)` first when that matters.
- **Dollars round to the cent.** Dividing by zero gives no answer.
- **`due(date, 30)`** is that many days later, or the next working day when that is a weekend or a legal holiday. It knows
  federal holidays and the District of Columbia's, which is what a tax deadline uses. It doesn't know a state's own.
- **`marginal(table, n)`** charges each row's rate on the part of `n` inside it, as tax brackets do. `lookup(table, n)`
  gives the value of the row `n` falls in.
- **`due(date, 30)`** is that many days later, or the next working day when that is a weekend or a legal holiday. It knows
  federal holidays and the District of Columbia's, which is what a tax deadline uses. It doesn't know a state's own.
- **`marginal(table, n)`** charges each row's rate on the part of `n` inside it, as tax brackets do. `lookup(table, n)`
  gives the value of the row `n` falls in.
- **`due(date, 30)`** is that many days later, or the next working day when that is a weekend or a legal holiday. It knows
  federal holidays and the District of Columbia's, which is what a tax deadline uses. It doesn't know a state's own.
- **`marginal(table, n)`** charges each row's rate on the part of `n` inside it, as tax brackets do. `lookup(table, n)`
  gives the value of the row `n` falls in.
- **`due(date, 30)`** is that many days later, or the next working day when that is a weekend or a legal holiday. It knows
  federal holidays and the District of Columbia's, which is what a tax deadline uses. It doesn't know a state's own.
- **`marginal(table, n)`** charges each row's rate on the part of `n` inside it, as tax brackets do. `lookup(table, n)`
  gives the value of the row `n` falls in.
- **Nothing is run.** A rule is read into a small tree and worked out. It can't loop, call out or change an answer. Rules
  that go in a circle are refused, and a form has limits on its length and depth.

The agency's side doesn't trust the phone. It works out each sum and each rule again, and refuses a record where one is off.

## Next to the IRS Fact Graph

The [Fact Graph](https://github.com/irs-public/fact-graph) is the IRS's engine for tax rules. It is Scala that
runs in a browser and on a server, with facts and their rules written in XML. It was the model for two things here: facts
are either given or worked out, and a missing fact leaves what depends on it incomplete.

They do different jobs. The Fact Graph is for working out tax. This describes a whole form: its questions, wording,
documents, notices, signers and how it is finished. Its math is much smaller, on purpose. A form that needs the tax
code should ask the agency's engine for the figure and not copy the rules here. The Fact Graph's own specification page
couldn't be opened when this was written, so this comparison comes from its README and documentation index.

## Social Security numbers

`SocialSecurityNumber` is a fact and never a question. The person doesn't type or see it. Login.gov already
[offers it as an attribute](https://developers.login.gov/attributes/) to agencies that ask for it at sign-in, so the
record says the number goes with the verified identity. In this prototype nothing sends one. Someone who
has no number is told the form can't be finished here.

Another person's number is `PersonSSN`, and where an agency should pay is `BankAccount`. Real forms can't do without them:
a joint return, a SNAP application and an S corporation election all ask. Both are sealed to the agency with everything
else, and shown with only the last four digits. In this prototype there is no box to type one in. **Use a sample number**
puts in a made-up one that could never be issued.

## When someone else fills in a part

An employer finishes an I-9, and a caregiver finishes part of a VA application. `@by` marks that part. The first person
never sees its questions. They sign, then the next person answers and signs, and only then is the form sealed. The
agency's side refuses it if a part or a signature is missing. In the prototype one screen stands in for both phones, and a
“Browser harness” link moves between them. How a half-finished form gets from one phone to another is not designed yet,
and the record that arrives holds both parts together.

## Languages

A translation sits beside the English in the same form, and words the form doesn't have are refused, so a changed question
can't keep an old translation. The record's names and values stay as the agency wrote them. The words a person signs are
the ones they read, and the agency's side checks them in that language. Utah's SNAP application is the one form done in
full, in Spanish. Utah [publishes its own Spanish form](https://jobs.utah.gov/forms/61appsp.pdf), and some labels are
its. The rest are ours, and nobody has reviewed them.

## What it can't do

It doesn't take every form. These need more than this version has:

- **A full tax return.** The sample Form 1040 takes wages, interest, children and the standard deduction, and its tax
  matches the Tax Table. It has no schedules, no earned income credit and no figures from last year.
- **Rules that differ by state** inside one form, as voter registration has.
- **Right-to-left languages**, such as Arabic.
- **Taking a payment.** The form says what the fee is and who collects it.
- **Passing a form between two phones**, as above.
- **Documents over 10 MB in all.**
- **Ink, a notary or a visit** are named and the form is filled in and saved as a PDF. America doesn't finish them. The
  PDF is its own layout and not the agency's form, so an agency may not take it.
- **Deciding who is eligible.** The agency decides.

## How much it covers

[The coverage list](coverage.md) ranks forms by how often they are filed and says which are written.

## Tests

- [`schema.test.ts`](../../expo/src/hosted/schema.test.ts): the rules agree with JavaScript on the same expressions; what
  can't be read is refused; a changed sum, a broken rule or a missing signature is refused by the agency's side; each form
  survives the trip to JSON and back; the published schema takes each example and refuses damaged ones; each example is
  valid TypeScript.
- [`common.test.ts`](../../expo/src/hosted/common.test.ts): the 19 forms written for coverage, the tax figures, the 83(b)
  deadline, someone else's part, everyone on a list signing, fees, and the same record from Spanish and English.
- [`common.test.ts`](../../expo/src/hosted/common.test.ts): the 19 forms written for coverage, the tax figures, the 83(b)
  deadline, someone else's part, everyone on a list signing, fees, and the same record from Spanish and English.
- [`common.test.ts`](../../expo/src/hosted/common.test.ts): the 19 forms written for coverage, the tax figures, the 83(b)
  deadline, someone else's part, everyone on a list signing, fees, and the same record from Spanish and English.
- [`common.test.ts`](../../expo/src/hosted/common.test.ts): the 19 forms written for coverage, the tax figures, the 83(b)
  deadline, someone else's part, everyone on a list signing, fees, and the same record from Spanish and English.
- [`types.test.ts`](../../expo/src/hosted/types.test.ts): the forms themselves.
