# What an agency needs to take part

A companion to [the message design](messages.md). It answers one question: what is the least an agency would have to run to exchange verified messages and files with a person and with another agency, with no integration between the two agencies' systems? It describes a prototype that runs on localhost with invented agencies' keys. No agency has reviewed it, agreed to it or said it would accept anything made with it.

## Three things

| What | In the prototype | What it is for |
| --- | --- | --- |
| A mailbox on the service | The agency's entry in the directory, and its calls to `/v1/threads`, `/v1/notifications`, `/v1/rooms` (`notify/client.mjs` wraps them) | Sending to a person by pairwise identifier, and reading what is sealed to the agency |
| Two keys | A signing key (what the agency says) and a reply key (what is sealed to it). The public halves are in the directory | Everything an agency sends is signed; everything it receives only it can open |
| A verifier | `node notify/verify.mjs <message.json> [--file <file>]`, dependency-free | Checking that a message or file came from the agency named on it, unchanged |

That is all. There is no API between the two agencies, no shared database, no matching of one agency's records to the other's. The person brings the two together by adding the second agency to a conversation, and each agency checks the other's signature with the directory.

## What a caseworker would see

The sample receiving agency (`examples/agency-sender/group.mjs --role receiver`) prints this for a statement the person passed on:

```
VERIFIED
Signed by:     IRS (agency:irs)
Signed at:     2026-12-16T22:00:02.624Z
Conversation:  room_...
Kind:          statement
Statement:     Income for a program application
  tax_year: 2025
  amount: $41,200 to $41,299
  basis: Wages employers reported for you
  program: Medicaid review
  expires: 2027-03-31
  for: utah-dws
```

and, for the same letter with one byte changed, `NOT VERIFIED` and "The file is not the one that was signed: its contents differ". The people, amounts and agencies' keys are invented. The command exits 0 or 1 and has `--json`, so a case system can call it and store the result beside the file.

## The person's side

The other half of the argument is what the person does. A sample exchange: an agency asks a question, the person answers, the agency sends a letter.

| Step | A secure message as it usually works today, described generally | Here, as the walk in this repo does it |
| --- | --- | --- |
| 1 | An email or text arrives saying there is a message, without the message | A notification arrives naming the agency and its template line |
| 2 | Open the link, or find the agency's site | Tap it; the phone checks the person's face or fingerprint |
| 3 | Sign in to that site | The thread opens on the message, signature already checked |
| 4 | Complete a second factor | Tap one of the offered answers, or type one |
| 5 | Find the message centre and open the message | The letter arrives in the same thread; Open it |
| 6 | Answer in the site's form, or by phone or mail if it takes no replies | |
| 7 | Later: another email, and steps 2 to 5 again to read the letter | |

Five steps against seven, and the count repeats for each agency a person deals with on the left and does not on the right. The left column is a general description, not any particular agency's site, and no figures are claimed for it: some sites are shorter and some take replies. What the right column removes is the sign-in per site, because the phone is already the person's signed-in, verified device.

What is and is not built of the right column: the thread, the signature check, the quick replies and the file are built and walked in a browser. Steps 1 and 2 are written for the phone build (the notification's line, the tap, the system face check, landing in that agency's thread) and tested on the service side. On an iPhone simulator the face check and the landing in the thread have run, started by a launch argument that stands in for the tap; a notification banner and a tap on one have **not** been seen, nothing has run on a phone, and delivery from the service to a real phone needs an Apple push key that does not exist here. The walk therefore starts at step 3, from the app's own "sent you a message" line. That gap is stated in [the production design](../production/login-gov-changes.md).

The app is never the only route. A person without the app, or who switches an agency off, gets what they get today: the letter by mail, the agency's own site, the phone line. Every sample message that matters says a paper copy is coming too, and an agency is told `undelivered` with no reason so it falls back to its usual channel.

## Compared with email as it exists

Email between agencies and the public already has signing and encryption. What each piece does and does not do, as far as this prototype's author understands them; an agency's mail team would know its own setup better.

| | What it gives | What it leaves |
| --- | --- | --- |
| DKIM, SPF, DMARC | A receiving mail server can tell that a message came through the sending domain's servers | It is checked by servers, not shown to people as a verified sender in a way they can rely on, and it does not survive forwarding of an attachment on its own |
| S/MIME | A message signed by a certificate tied to an address, and encrypted to recipients who have certificates | Members of the public do not have certificates; a signed attachment saved out of the mail loses its signature unless separately signed |
| Secure message portals | Confidentiality, and the agency controls its own records | A separate sign-in per agency, and nothing another agency can verify without calling the first |

What this adds: the person is in the conversation and controls who is in it; every message and file carries the sending agency's signature in a form any member can check later with one command, including after it is saved to a case file; everything is sealed to the members, so the service in the middle holds no words; and agencies address the person by a pairwise identifier, so the service is not a way to join their records.

What email already does and this does not: it reaches everyone, needs no app, has decades of records practice, and works when the service in the middle is someone else's.

## What would still be needed in reality

- **A directory and its governance.** Who may be listed, who vouches for a key, how a key is replaced and what happens to statements signed with the old one. The prototype has a JSON file.
- **Records.** Each agency's retention of what it sent and received, and of the verification result. The prototype keeps an audit chain of metadata and nothing else.
- **Accessible files.** A signature fixes the bytes, so the agency has to make the file accessible before signing it.
- **Each agency's rules on acceptance.** Whether a signed statement from another agency counts as verification for a program is that program's decision, under its own law and policy. Nothing here decides it, and no citation is offered because none was checked.
- **Templates.** The one statement template was made up for the example. Real ones would be agreed between the agencies that issue and accept them.
- **Authority to operate the service at all**, privacy documentation, security assessment, and who runs it.
