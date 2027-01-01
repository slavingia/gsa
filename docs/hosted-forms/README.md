# A state's own form, inside America

A design, by Sahil Lavingia, for a form a state writes and decides on without running a website for it. The first one is
Utah's weekly unemployment claim, in the prototype. It is a concept. It is not an official Login.gov or GSA product or
plan. Utah, the Labor Department and GSA have not asked for it, reviewed it or agreed to it.

To see it: open [the unemployment claim](../../prototype/?start=claim), press **Verify with America**, then
**File your weekly claim**. **Browser harness: see Utah's side** opens the staff's queue.

This form was written by hand. [A form from nothing but its types](types.md) is the next step: an agency gives a type, and
America makes the form.

## Why

A person claiming unemployment [files again every week](https://www.law.cornell.edu/regulations/utah/Utah-Admin-Code-R994-403-105a).
That is a short form, a few rules and someone to look at the odd answer. For it, each state runs a public website that has
to be kept safe. A state that did not need the public half would have less on the open internet to protect.

It is also part of an answer to [an outage](../continuity/README.md): a form that does not live on the state's servers does
not go down with them.

## Who does what

| | |
| --- | --- |
| The state | Writes the questions, holds the key, opens the answers, asks more, decides, hears appeals, pays |
| America | Shows the questions, seals the answers on the phone, carries them, drops its copy once the state has it |
| The state's own systems | Wage records, payments, tax and the case file. None of it comes to America |

America does not claim or pay anything for anyone. The form is the state's.

## How it works

1. The person answers. Every answer is a choice in the prototype.
2. The phone checks their face, then seals the answers to the state's public key. America carries the result and cannot
   open it. **See what America sees** shows that very text.
3. The state's desk picks it up and opens it with a key America has never had. America then deletes its copy.
4. A claims worker allows the week, does not allow it and gives a reason, or asks a question.
5. What they send back is sealed to that one phone. The banner says only that there is a message. The person opens it with
   Face ID, and replies the same way.

The sealing is the envelope [the notification design](../notifications/README.md) uses for replies, in
[`envelope.ts`](../../expo/src/notify/envelope.ts): P-256 key agreement, HKDF, AES-GCM and a signature.
[`form.ts`](../../expo/src/hosted/form.ts) is the form, and [`desk.ts`](../../expo/utah/desk.ts) is the desk.

## What America can still see

- That something was sent to a state, and when, and its size.
- A made-up name for the person at that state, which is different at every state. The sign-in service has to know who
  verified, so whoever runs it could join the two.
- When the state answered.

## What it costs

- **A state that loses its key loses what was sealed to it.** Nobody can get it back. A state would need a spare key kept
  apart, and a way to change keys.
- **America cannot help with a claim it cannot read.** Support, fraud checks and corrections that need the answers are the
  state's.
- **A person has to trust the app.** Whoever ships the app could ship one that does not seal. Published code and builds
  that others can check make that harder to hide. They do not make it impossible.

## Rules the tests hold

[`form.test.ts`](../../expo/src/hosted/form.test.ts):

- Only the state's key opens a claim, and no answer or name can be read in what travels.
- A claim that was changed, or signed by another phone, does not open.
- What the state writes opens on that phone alone, and only if the state signed it.
- The state's private keys are not in America's code or in its built files.
- A question that does not apply is not asked, and a claim with a question unanswered cannot be sent.

## What is real and what is not

- **Real:** the sealing, the signatures and the opening, in the browser, each time. The keys are samples, and the state's
  private ones are in this public repository, in the Utah stand-in.
- **Acted:** the desk. It is a page on the same phone, where a state would have its own screens. Jordan's claim is the one
  you filed. The other two in the queue are samples. No server carries anything: one app hands it to the other.
- **Not built:** a tie between the sealed claim and the verified person. The name inside a claim is the phone's word. A real
  one needs Login's signed statement in the envelope, for the state to check.
- **Not built:** keys held in a state's own hardware, a spare key, staff sign-in, a record of who opened what, other languages, and a way for people without a phone. The phone line and the offices would
  have to stay.
- **Not covered:** a new claim, which needs a Social Security number, wages and an employer's side. The backup form in the
  [outage design](../continuity/README.md) is sealed by its own server, not on the phone, and does not come to this queue.
- **Not reviewed:** nobody outside has looked at the cryptography. None of it has run on a phone.

## Sources

Read December 31, 2026. The questions follow
[Utah's Claimant Guide](https://jobs.utah.gov/ui/jobseeker/ClaimantGuide.pdf): work or paid training that week, gross pay,
able and available for full-time work, work refused, and at least four new employer contacts. The dollar amounts to choose from are
samples. A real form asks for the exact figure, the employer and the dates.
