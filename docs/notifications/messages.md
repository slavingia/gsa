# Writing back: two-way messages, in one Chat

A design, by Sahil Lavingia, that extends [the notification service](README.md) so that a person can answer an
agency, and puts all of it in one Chat tab in the app. It is a concept. Nobody at GSA, Login.gov, the IRS, Utah, the
State Department, the National Design Studio, Apple or Google has seen it, asked for it or agreed to it, and every
person, case and message in it is invented.

It is built far enough to run. [`notify/`](../../notify/) carries the messages,
[`openapi.yaml`](openapi.yaml) describes the API, [`examples/agency-sender/converse.mjs`](../../examples/agency-sender/converse.mjs)
is what an agency would write, and the app has the Chat tab.
[What is real and what is acted](#what-is-real-and-what-is-acted) says exactly how far.

## The idea

The notification service lets an agency tell a person something. Most of what an agency needs next is an answer:
which address, yes or no, did anything change. Today that answer travels by paper form, a phone queue, or a message
centre the agency built for itself and the person has to find and sign in to.

With one more step the same service carries the answer back:

1. The agency opens a **conversation** about one matter with a person it already knows by the identifier it got at
   sign-in, and sends a question in it. The question is sealed to the person's phone like any notice.
2. The person reads it in the app after the phone checks their face, and replies. The reply is sealed on the phone
   to a key only the agency holds, and signed by the phone.
3. Login.gov holds the sealed reply until the agency collects it, by webhook or by asking. It cannot read it.
4. The agency answers in the same conversation, and closes it when the matter is done.

An agency gets secure two-way messaging by calling an API. It builds no message centre, no inbox and no app.

## One Chat, following America.gov

[America.gov](https://america.gov) is the government's front door on the web, run by GSA: one box that says
"Describe what you need", answers that link to official sources, and steps finished in the conversation
([how it works](https://america.gov/how-it-works)). The app's Chat tab follows that interaction pattern on the
phone, so a person meets the same thing in both places: a greeting, one ask box with an example question, and a box
docked at the bottom of every conversation. It does not use America.gov's name, mark or artwork, and nobody who
works on America.gov has seen it.

The tab holds two kinds of conversation:

- **Questions.** Ask anything, get an answer with its sources. In the prototype the answers are written ahead of
  time for four questions; [no model is called](#what-is-real-and-what-is-acted).
- **One conversation with each agency.** Everything that agency sends through the notification service arrives
  here as a message: updates, questions, and its answers to what the person wrote. There is no separate inbox.

### What the phone can do that the website cannot

The website promises that no account is needed and that the conversation disappears when you leave. Both are right
for an anonymous page, and both mean it can only ever say general things.

On the phone the person is signed in and verified, so a conversation can carry things addressed to them:

| | America.gov, anonymous | Chat in the app, signed in |
| --- | --- | --- |
| General questions | Yes | Yes |
| A message from an agency about your own case | No | Yes, sealed to the phone |
| Your reply to that agency | No | Yes, sealed to the agency |
| A step that uses what you have already proved | You type it in | Opens a flow in the app with it filled in |
| What is kept | Nothing after you leave | Questions: nothing after you close the app. Agency conversations: kept on the phone, because they are your correspondence |

So the promise splits in two rather than breaking. What you ask stays as private as on the website: it is not
tied to your account and is gone when you close the app, and the app says so under every answer and offers to clear
it sooner. What an agency writes to you is a letter, and letters are kept. Whether a question typed by a signed-in
person can truly be handled without being linked to them is a design constraint for whoever runs the assistant, and
an [open question](#open-questions) here.

### A message that opens a flow

A conversation is also where a task can start. Two message types do that, and they are the seam for forms:

- An **answer** may carry a step (`step` in [`assistant.ts`](../../expo/src/notify/assistant.ts)): a card with a
  title, a line about it and Continue. It opens a screen in the app, or the person's conversation with an agency.
  "I moved" ends in a step that opens the app's address flow.
- An **agency message** may carry a link to a page on the agency's own site. Where the app has a screen for that
  page (`SCREENS` in [`directory.ts`](../../expo/src/notify/directory.ts)), the button opens the screen.

A form described by a published schema would be hosted the same way: the message names the form, and Continue opens
it with the person's proved details filled in. Rendering such a form is not part of this design.

## What exists

| | What it does | What I take from it |
| --- | --- | --- |
| **VA secure messaging** | Veterans [send and receive messages with their VA care team](https://www.va.gov/health-care/send-receive-messages/) in My HealtheVet and the VA app. VA says to expect a reply within three business days and not to use it for anything urgent. | Two-way messaging with government works at scale when the person knows who they are writing to and how soon to expect an answer. It stops at VA's edge, and VA built and runs all of it. |
| **my Social Security Message Center** | SSA puts notices in an online Message Center and lets people [opt out of mailed copies](https://www.ssa.gov/myaccount/opt-out.html) of those available online. | An agency-run inbox for notices, and a real precedent for choosing electronic over paper. I found no way to reply in it. |
| **Digital Post, Denmark** | [One national mailbox](https://en.digst.dk/systems/digital-post/about-the-national-digital-post) for mail from public authorities, with legal effect under the Digital Post Act unless a person is exempt. People [can write to authorities and reply](https://lifeindenmark.borger.dk/digitalpost), and since 2024 [on behalf of a relative](https://en.digst.dk/news/news-archive/2024/november/citizens-can-now-write-digital-post-on-behalf-of-their-loved-ones/). | The closest thing to this design that runs for a whole country, and it is two-way. It is mandatory and has legal effect, which this design is not and does not claim. |
| **myGov Inbox, Australia** | One inbox for linked services. The tax office says plainly: ["You can't reply to messages we send through your myGov Inbox"](https://www.ato.gov.au/online-services/online-services-for-individuals-and-sole-traders/ato-online-services-and-mygov/ato-and-mygov-communications). | A shared inbox without replies sends people back to the phone. The reply is the part worth adding. |
| **GOV.UK Notify** | Services send texts through one API and [can receive replies](https://governmentasaplatform.blog.gov.uk/2017/08/10/gov-uk-notify-letters-and-texts-replies/), collected by API or callback ([documentation](https://docs.notifications.service.gov.uk/rest-api.html)). | The same two ways to collect a reply are offered here. A text reply crosses carriers in the clear, which is why nothing sensitive can go in one. |
| **America.gov** | [A conversation as the front door](https://america.gov/how-it-works), with sources on every answer and no account. | The pattern the Chat tab follows, and the reason it has an ask box at all. |

The links go to each service's own pages. In December 2026 I opened the VA, Danish, GOV.UK and America.gov pages.
The SSA and Australian pages refuse automated readers, so what is said about them comes from search results that
quote them. I have not used an account on any of these services.

## Privacy by construction

Everything in [the notification design](README.md#privacy-by-construction) still holds. A message in a conversation
is a notice: a registered template for the lock screen, sealed words, the same delivery states. These are the
additions, each held by [a test](../../notify/threads.test.mjs).

**A reply is sealed to the agency.** An agency that wants replies registers a second public key, used only to
receive. The phone seals each reply to it the same way an agency seals a notice to the phone: an ephemeral ECDH key,
HKDF-SHA-256, AES-256-GCM, with the agency, the recipient, the phone and the conversation bound into the key and
the authenticated data. A reply cannot be moved to another conversation or another agency.

**A reply is signed by the phone.** At enrolment the phone makes a signing key as well as its sealing key. It signs
every reply, Login.gov checks the signature before accepting it, and the agency checks it again after opening. A
stolen access token cannot post a reply by itself.

**What Login.gov sees.**

| It sees | It never sees |
| --- | --- |
| That an agency opened a conversation with a pairwise identifier, and the agency's own reference for it | What the conversation is about |
| That the person replied, when, from which phone, and how large the sealed reply was | A word of the reply |
| When the agency collected a reply, and when it closed the conversation | A word of the agency's messages |
| Whether the person muted the agency or allows read receipts | |

A request that carries `text`, `body`, `subject` or similar in the clear is refused, for replies as for notices.
The service deletes a sealed reply as soon as the agency confirms it has it, and after 30 days if it never does.

**What it still has to be trusted for.** Login.gov is the directory: it tells an agency which keys belong to a
person's phones and tells the phone which keys belong to an agency. A dishonest directory could hand out its own
keys. That is the same trust agencies already place in Login.gov when it says who signed in. Publishing agency keys
somewhere the agency controls, and showing a person their phone's key to compare, would narrow it; neither is built.

**The reply counter.** Each reply carries its number in the conversation inside the seal, so an agency can tell if
one was dropped or repeated on the way.

## The person's controls

- **Who may start.** Only an agency the person has already signed in to through Login.gov can open a conversation,
  because only it holds an identifier for them. Nobody else can address them at all.
- **The person replies only to what they were sent.** A reply box appears when an agency has an open conversation
  with them, and goes when the agency closes it.
- **Mute.** Messages from a muted agency still arrive in its conversation, without a sound or a banner. The agency
  is not told.
- **Stop.** The existing switch for an agency stops delivery entirely. The agency sees "undelivered", as for someone
  with no phone, and uses the channel it would have used anyway.
- **Read receipts are the person's choice.** In a conversation an agency learns that a message was opened only if
  the person has turned on "Tell the agency I read it". It is off to begin with.
- **Limits.** An agency's first message in a conversation counts against its daily limit like any notice. Answering
  something the person wrote does not, so the person sets the pace. One agency can hold five open conversations with
  one person, and ten uncollected replies in one.
- **"I wasn't expecting this"** is on every agency conversation, with the same report to Login.gov.

## Against phishing

- **The sender is verified, in both directions.** The agency's name and seal come from the directory and its
  signature is checked on the phone. The phone's signature is checked by the service and by the agency.
- **No links to sign-in pages.** A link in a message must be `https` on a domain the agency registered, or the app
  removes it and says so. The app never opens a sign-in page from a message.
- **Never a secret.** Under every reply box: "Never send a password or a sign-in code: no agency will ask for one
  here." No template asks for one.
- **"Was this you?" stays.** Login.gov's own sign-in alerts arrive in the same Chat, in a conversation of their
  own, and cannot be muted or switched off.
- **Answers the agency offers.** A question may carry up to three short answers to tap, so that a person need not
  type an address or a number at all.

## The agency API

[`openapi.yaml`](openapi.yaml) has the full description. The additions:

| | |
| --- | --- |
| `POST /v1/threads` | Open a conversation with a recipient. Requires `Idempotency-Key` and a registered reply key. |
| `POST /v1/notifications` with `thread` | Send a message in it. Same envelopes, same states, same webhook. |
| `GET /v1/threads/{id}`, `GET /v1/threads` | The conversation: who wrote when, and the state of each message, never the words. |
| `GET /v1/replies` | Sealed replies waiting to be collected, optionally for one conversation. |
| `POST /v1/replies/{id}/ack` | Confirm a reply was opened and stored. Login.gov deletes its copy. |
| `POST /v1/threads/{id}/close` | Close it. Neither side can add to it. |
| `PUT /v1/webhook` | Unchanged. It now also delivers `thread.reply`, carrying the sealed reply, signed with HMAC-SHA-256. |
| `GET /v1/recipients/{recipient}/keys` | Now also returns each phone's signing key, to check replies against. |

[`notify/client.mjs`](../../notify/client.mjs) wraps these in about twenty more lines, and
[`converse.mjs`](../../examples/agency-sender/converse.mjs) asks a question, waits for the reply by webhook or by
polling, opens it, answers and closes.

**Attachments are designed, not built.** A photo or a PDF would be sealed on the phone with a fresh key, uploaded as
an opaque blob with a size limit, and referenced from the sealed reply with its key and hash. Login.gov would store
ciphertext only, which means it cannot scan for malware: the agency must, after opening. That, the size of the
blobs, and what a phone should refuse to open in the other direction are why it is left out.

## Records and retention

A conversation with an agency is the agency's correspondence with a member of the public. Whether it is a federal
record, under which schedule, and for how long, is for each agency's records officer, and the design does not answer
it. What the design does is keep Login.gov out of the question as far as it can: it never holds readable content,
deletes sealed content once delivered, and keeps only the log of who wrote when. An agency that must preserve a
message has the plaintext it sent and the plaintext it opened. Whether Login.gov's log is itself a record, and how
long it is kept, remains [open](README.md#open-questions).

On the phone, agency conversations are kept until the person removes the app. A new phone starts empty, because
messages are sealed to the old phone's key; the agency's own account still has them.

## What is deliberately not built

- **A person starting a conversation with an agency.** That needs triage inside the agency: who reads it, how soon,
  what happens when nobody does. VA can promise three business days because it staffed for it. Here the agency
  always writes first, about a matter it already has open.
- **Attachments**, as above.
- **Conversations between agencies, or with more than one person**, such as both parents on one case.
- **A copy of a reply on the person's other phones.** A reply is sealed to the agency only. The phone that wrote it
  keeps its own text.
- **Legal notice.** A message here has not served anybody with anything, exactly as for notices.
- **An assistant.** The answers in Chat are written by hand. Nothing here chooses, tunes or evaluates a model.
- **Forms.** A message can open a flow; rendering a form from a schema is separate work.

## Open questions

These are questions, not conclusions. I am not a lawyer and none of this has been reviewed by one.

- **Can a question asked by a signed-in person stay unlinked from them?** The app could send questions without the
  account's identifier, but the phone, the network and the timing still say a good deal. What would the assistant's
  operator have to promise, and could it be checked?
- **Should the assistant ever see agency conversations?** Here it does not: it only knows that one exists, on the
  phone, to offer a way into it. Summarising a sealed message would mean unsealing it for a model.
- **Whose record is a reply,** and does collecting one through Login.gov change how an agency must log it?
- **Plain language and other languages for replies.** The lock-screen line is translated by template. A person
  writing in Spanish to an agency that reads English is not handled.
- **Abuse in the other direction.** A person can write anything in a reply. The limits bound volume, not content,
  and Login.gov cannot read content to moderate it. Is closing the conversation enough?
- **Delegates.** Someone who acts for a relative should be able to answer for them, as Denmark now allows.

## What is real and what is acted

| | |
| --- | --- |
| **Real, end to end** | The service's conversation rules, with tests. A conversation over HTTP on one computer: `converse.mjs` as the State Department opens a conversation and asks; the app in Chrome, connected to the service, fetches and unseals the question; the reply typed there is sealed to the agency's key, signed, posted, delivered to the agency by webhook, opened and acknowledged; the agency's answer and its closing of the conversation reach the app. Nothing readable appears in the service's log. |
| **Acted** | On the static site no service runs. The State Department's question in "Chat with three agencies" is written into the app, and so is its answer, which arrives a few seconds after any reply. The reply is still sealed with Web Crypto to a key made in the browser, and it goes nowhere. The face check passes by itself. |
| **Scripted** | The answers to questions. Four are written by hand in [`assistant.ts`](../../expo/src/notify/assistant.ts), each with links to the official page it was written from, and matched by a word in the question. Anything else gets "I only have answers written for a few questions so far." No model is called and nothing typed leaves the page. |
| **Written, never run** | Everything native, as before. The reply box has not been used on a phone, so how it behaves above a phone's keyboard is untested. Voice and document upload, which America.gov describes, are not here. |
| **Not built** | Attachments, a person starting a conversation, persisting conversations across a restart of the service or a reload of the app, and key rotation. |

### Run it

```sh
node notify/server.mjs                           # then open http://127.0.0.1:8793/
node examples/agency-sender/converse.mjs         # the State Department asks Jordan Rivera a question
```

Open the conversation in Chat and reply. The second command prints the reply once it has opened it, answers, and
closes the conversation. `--agency utah-dws`, `--to casey` and `--poll` vary it, and
`http://127.0.0.1:8793/sender/` has the same thing under "Ask and answer".

## In the production profile

The production app ("Login") shows each agency's messages as its own thread beside the assistant's conversation, using the same envelopes and the same device endpoints described here, through a client that holds no sample data (`expo/src/login/messages.ts`). What it does, what the sign-in server learns, and what is missing for a thread to persist across sign-ins are in [the production design](../production/login-gov-changes.md#messages-from-agencies-one-thread-each-beside-the-assistant).
