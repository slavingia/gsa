# America.gov's assistant, paired with the Login.gov app

A design by Sahil Lavingia. It is a concept: nobody at GSA, Login.gov, SSA or any agency has seen or agreed to it. The look of America.gov in the prototype is invented.

Try it: `?start=america` in the prototype.

## The question

America.gov is an assistant: a person asks it things and it calls agency tools for them. Some of those tools touch records that carry a Social Security number. Where should that data flow, and who should be able to act on it?

## The proposal on the table, and why I'm not convinced

One sketch has America.gov's page, served from GSA's own servers through GSA's Cloudflare, call SSA's API directly from the browser, in the style of Stripe.js. The idea is that GSA's servers never touch the SSN.

That works for Stripe because **Stripe** serves the script, from Stripe's own domain, inside an iframe the merchant's page can't read. The merchant never runs code where the card number lives. In this sketch GSA serves the script. Every line that runs next to the SSN is GSA's, and the boundary exists only on the diagram:

- **GSA's code can read it.** A change to the page, or a bad deploy, could log the SSN or send it anywhere.
- **The browser is a weak place to hold it.** A cross-site scripting bug, a compromised dependency or a browser extension sees what the page sees.
- **SSA has to accept calls straight from browsers.** That means a token living in the page, cross-origin rules to manage, and no server it can hold accountable for each call.
- **The assistant makes it worse.** If the assistant's tools run in that page, the SSN is a few steps from the language model's context.

## The paired model

The assistant asks. The **Login.gov app** acts.

1. **Connecting.** America.gov connects through Login.gov. In the app, the person chooses which agencies the assistant may ask for summaries. The assistant gets a verified name and the fact that Login.gov verified the person. It never gets the birth date, the SSN, the ID or a credential it could reuse.
2. **Reading.** Questions to the allowed agencies just run. Each agency answers with a short fact, such as "refund approved, $1,284" or "address on file: Provo", never the record. The chat shows each answer as a card naming the agency and what was asked.
3. **Acting.** Anything that changes a record becomes a single approval card in the chat, covering every agency the task needs. It opens the Login.gov app, which shows exactly what goes where. The person confirms with Face ID, and the phone signs the change and sends it to each agency. The assistant gets a receipt, not a token.
4. **Ending.** America.gov is one line in Activity. Ending it signs the assistant out everywhere.

The SSN moves only between the agency and the Login.gov app, sealed to the phone's key, the same way the [notification service](../notifications/README.md) seals messages. GSA's web servers, America.gov's page and the language model never hold it.

## Why this isn't confusing

Agent chats go wrong when every tool call is a bubble and every bubble asks for something. Here there are only three kinds of item, and each looks different:

| What | How it looks | Needs the person? |
| --- | --- | --- |
| The assistant's words | Plain bubble | No |
| An agency's answer | Card with the agency's name, what was asked, and the fact | No, already allowed at connect |
| Something that changes a record | One yellow card, "Waiting for you in Login.gov" | Yes, once per task, on the phone |

Reading is allowed once, at connect. Acting is confirmed once per task, not once per agency or per tool call. Confirmation always happens in the same place, the Login.gov app, so a person learns one habit: changes are confirmed on my phone in Login.gov, never in a chat.

That habit is also an anti-phishing property. A fake America.gov can chat, but it can't make a change, because it can't make the Login.gov app show an approval that the phone then signs.

## What it means for the backend

- **STS (token exchange)** still has a role, but for reads only: America.gov exchanges its Login.gov token for a narrow, short-lived token to ask one allowed agency one kind of question. Tokens that can change a record are never handed to America.gov.
- **Writes go device → agency**, signed by the key the Login.gov app made at enrolment. The agency checks the signature against Login.gov's directory. That's the same shape as the notification service's sealed envelopes, run in the other direction.
- **People without the app** confirm in a Login.gov web page with a fresh sign-in instead. It's weaker than a device signature, but it still keeps the decision out of America.gov.

## Open questions

- Which agencies would accept a device-signed change, and under what authority? SSA's address change today needs the person's own sign-in.
- Does a summary answer, such as "address on file: Provo", count as a disclosure from a Privacy Act system of records to America.gov? It probably needs a routine use or consent language.
- What is America.gov's role when the language model is wrong? The approval card has to state the change exactly, because the person should never be approving the model's paraphrase.
