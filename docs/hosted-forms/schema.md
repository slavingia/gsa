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
- `examples/` has five forms. Each comes as types, as JSON, and as a JSON Schema for the record the agency gets.

`npm run schema` in `expo/` writes them all except the page, and a test fails if they are out of date.

## What a comment can say

On the form:

| Tag | Means |
| --- | --- |
| `@form`, `@omb`, `@notice`, `@due`, `@without` | The form's number, its OMB number, notices, the deadline, and what it leaves out |
| `@sign` | The words a person signs |
| `@signer Spouse: joint.spouse when joint` | Someone else signs, who they are, and when |
| `@finish sealed`, `ink`, `notary` or `in-person` | How it ends. Only `sealed` is sent from the phone |
| `@rule` | Has to be true before it can go (see below) |

On a question:

| Tag | Means |
| --- | --- |
| `@help` | A line under it |
| `@when pay > 1000` | Asked only when this is true |
| `@compute onReturn + otherBalances` | Worked out, shown and never asked |
| `@rule payment <= total: The payment can't be more than you owe.` | Has to be true, and what to say when it isn't |
| `@sample`, `@min`, `@max`, `@each`, `@record` | As in [the types](types.md) |

A tag the reader doesn't know is refused, so a misspelled rule can't be quietly skipped.

## The rule language

```
|| && !   === !== < <= > >=   + - * /   test ? a : b   ( )
12.5   'text'   true   false   today   a.name.in.the.form
min max round floor ceil       years(from, to) days(from, to)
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
has no number is told the form can't be finished here. Another person's number, such as a spouse's, has no place yet.

## What it can't do

It doesn't take every form. These need more than this version has:

- **Tables and other forms.** A tax return looks up brackets and pulls from schedules. Neither is possible here.
- **Another person's Social Security number**, and bank account numbers for a payment or direct debit.
- **Paying a fee** with a form.
- **Other languages.** A form has one set of words.
- **Documents over 1 MB in all.**
- **Ink, a notary or a visit** are named and the form is filled in and saved as a PDF. America doesn't finish them. The
  PDF is its own layout and not the agency's form, so an agency may not take it.
- **Deciding who is eligible.** The agency decides.

Five real forms have been written in it: IRS Forms 9465 and 14039, VA Forms 10-10EZ and 21-0966, and Utah's weekly
claim. Each lists what it leaves out. Five forms don't show that the rest would fit.

## Tests

- [`schema.test.ts`](../../expo/src/hosted/schema.test.ts): the rules agree with JavaScript on the same expressions; what
  can't be read is refused; a changed sum, a broken rule or a missing signature is refused by the agency's side; each form
  survives the trip to JSON and back; the published schema takes each example and refuses damaged ones; each example is
  valid TypeScript.
- [`types.test.ts`](../../expo/src/hosted/types.test.ts): the forms themselves.
