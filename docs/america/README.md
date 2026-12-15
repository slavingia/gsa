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

1. **Connecting.** America.gov connects through Login.gov and gets only a verified name and the fact that Login.gov verified the person. It never gets the birth date, the SSN, the ID or a credential it could reuse. It isn't given any agency up front.
2. **Asking, just in time.** The first time the assistant needs an agency, the chat shows one card, "Waiting for you in Login.gov", which opens the app with exactly what it would ask (the IRS, for your 2025 refund status) and what it would get back (whether it's approved, and the amount). The person allows it **just this once** or **always for that agency**. "Always" is its own line in Activity and can be ended there.
3. **Reading.** Each agency answers with a short fact, never the record. The chat shows each answer as a card naming the agency and what was asked.
4. **Acting.** A change is asked for as a whole task. "I moved" becomes one request: check the address at the IRS, Social Security and VA, and update any that differ. The phone signs each change and sends it. "Always" is never offered for a change, and the assistant gets only what changed.
5. **Ending.** America.gov is one line in Activity. Ending it signs the assistant out everywhere.

The SSN moves only between the agency and the Login.gov app, sealed to the phone's key, the same way the [notification service](../notifications/README.md) seals messages. GSA's web servers, America.gov's page and the language model never hold it.

## Why this isn't confusing

Agent chats go wrong when every tool call is a bubble and every bubble asks for something. Here there are only three kinds of item, and each looks different:

| What | How it looks | Needs the person? |
| --- | --- | --- |
| The assistant's words | Plain bubble | No |
| An agency's answer | Card with the agency's name, what was asked, and the fact | No, once it was allowed |
| A first question to an agency, or any change | One yellow card, "Waiting for you in Login.gov" | Yes, at that moment, on the phone |

Nothing is asked up front, when the person can't yet know what the assistant will need. Each agency is asked for the first time it matters, in words about the task at hand. "Always for the IRS" stops the next question to that agency; nothing stops the confirmation of a change. A change is confirmed once per task, not once per agency or per tool call. Only one request waits at a time, and the suggested messages hide until it's answered, so cards never pile up. Confirmation always happens in the same place, the Login.gov app, so a person learns one habit: changes are confirmed on my phone in Login.gov, never in a chat.

That habit is also an anti-phishing property. A fake America.gov can chat, but it can't make a change, because it can't make the Login.gov app show an approval that the phone then signs.

## What it means for the backend

- **STS (token exchange)** still has a role, but for reads only: America.gov exchanges its Login.gov token for a narrow, short-lived token to ask one allowed agency one kind of question. Tokens that can change a record are never handed to America.gov.
- **Writes go device → agency**, signed by the key the Login.gov app made at enrolment. The agency checks the signature against Login.gov's directory. That's the same shape as the notification service's sealed envelopes, run in the other direction.
- **People without the app** confirm in a Login.gov web page with a fresh sign-in instead. It's weaker than a device signature, but it still keeps the decision out of America.gov.

## Open questions

- Which agencies would accept a device-signed change, and under what authority? SSA's address change today needs the person's own sign-in.
- Does a summary answer, such as "address on file: Provo", count as a disclosure from a Privacy Act system of records to America.gov? It probably needs a routine use or consent language.
- What is America.gov's role when the language model is wrong? The approval card has to state the change exactly, because the person should never be approving the model's paraphrase.
