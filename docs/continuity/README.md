# When a state's claim system goes down

A design, by Sahil Lavingia, for two things a state could have ready: a sign-in in front of its old unemployment
system, and a small backup form that keeps taking claims while that system is off. It is a concept. It is not an
official Login.gov or GSA product or plan. No state, and nobody at the Labor Department, CISA or GSA, has asked for it,
reviewed it or agreed to it.

It runs on one computer: `node examples/backup-claim/demo.mjs`. The same story is in the prototype, on the
[unemployment claim](../../prototype/?start=claim): press **Browser harness: run an outage drill**.

## Why

In December 2026, unemployment systems in [at least 17 states were reported hit](https://thenationaldesk.com/news/americas-news-now/cyberattacks-hit-at-least-17-state-unemployment-systems-forcing-portals-offline),
and some states took their sites offline and sent people to the phone. The same report says it was unclear whether
every outage came from an attack.

**How attackers got in is not public.** Nothing here claims that a sign-in would have stopped them. The
[MS-ISAC brief of December 2026](https://portal.cisecurity.org/-/jssmedia/project/cisecurity/community-portal/emerging-threats/executive-threat-brief/12102026---ms-isac---executive-threat-brief---cyber-attacks-targeting-state-unemployment-insurance-systems.pdf)
does not say either. It does describe claimants' email and bank details being changed, and claims filed in the names of
people who have died, and it advises states to put fewer systems on the open internet.

That leaves three jobs this can help with:

| Job | What does it |
| --- | --- |
| Leave less of an old system open to anyone | The [gateway](../gateway/README.md): nothing behind it answers until a person has verified who they are |
| Keep taking claims while it is off | The backup form |
| Reopen without paying the wrong person | Everyone verifies again, and confirms the bank account before money moves |

## How it works

1. **On an ordinary day** the state's address points at the gateway, and the gateway asks for a verified identity
   before anything reaches the claim system.
2. **The system goes down.** A person at the state sets `GATEWAY_STANDBY=1` and restarts the gateway. The same address
   now shows the backup form, which runs on other machines.
3. **Someone files.** They verify with Login.gov or go on without it, answer four questions, and get a receipt with the
   date and time.
4. **The system comes back.** The state turns the switch off and sets `GATEWAY_SESSIONS_AFTER` to that moment, so no
   sign-in from before still counts. It reads the claims with a key the form never had.
5. **Before money moves**, the state asks each person whether the bank account on file is theirs. That step is drawn in
   the prototype. It is the claim system's own work, and no code for it is here.

## What the form asks, and what it leaves out

Name (from Login.gov when the person verified), last employer, last day, why the job ended, and how to reach them. It
has no field for a Social Security number or a bank account. A claim cannot be decided without the first, and the state
asks for it later, in its own system. An emergency site is the worst place to collect either.

Verifying is not required. The Labor Department tells states they
[must offer another way in](https://www.dol.gov/sites/dolgov/files/ETA/advisories/UIPL/2020/UIPL_02-16_Change-1_Acc.pdf)
to people who cannot use the electronic one, and Login.gov may be down on the same day. A claim filed without it is
marked, and the state checks the person before it decides anything.

## The date is the state's to give

A receipt proves when the form took a claim. It does not decide when the claim starts. In Utah, for one, a claim
[starts the Sunday of the week it is filed](https://www.law.cornell.edu/regulations/utah/Utah-Admin-Code-R994-403-101a),
and an earlier week needs good cause. A state that uses this should say in writing, before it needs it, that a claim on
the backup form counts as filed that day.

## Rules the tests hold

[`backup.test.mjs`](../../examples/backup-claim/backup.test.mjs) runs the gateway, a claim system and the form over HTTP.

- A person turns the switch, never the gateway. One that turned itself on could be pressed by an attacker.
- While it is on, a page nobody listed stays shut, and nothing reaches the claim system.
- The backup never gets the claim system's token, and the signed header it gets is not accepted there.
- The form answers only the gateway.
- Each claim is sealed to the state's public key. The form's server cannot read what it kept.
- A record that was changed is refused, whether the change is to the date, the receipt or whether an ID was checked.
- No receipt is shown unless the claim was kept.
- Claims with no ID check are limited to so many a minute. Verified ones are not.

## What this does not solve

- **A hole in the server.** The gate helps only if the state also blocks every other route in: the server's own
  address, vendor connections, staff sign-ins, file transfers. A sign-in does not fix a flaw in the system behind it.
- **A stolen or fooled sign-in.** Someone who can sign in as a person gets that person's page.
- **A break-in at the form itself.** What it already kept stays sealed. Whoever holds the server could still read new
  claims as they arrive, lose them, or stamp false ones with a false date. The state should copy the file off the
  server as it grows.
- **A flood.** The limit protects the disk, and during a flood it also turns honest people away. The edge in front
  should do the real work, and the phone line has to stay open.
- **Weekly claims.** People already receiving benefits certify each week. The backup form does
  not take those. The prototype has [a weekly claim that needs no state website](../hosted-forms/README.md).
- **The paperwork.** A state [needs an agreement signed by its governor or a delegate, and at least two to three weeks
  of testing](https://partners.login.gov/state-and-local). This has to be in place before the bad day.
- **Languages and assistive technology.** The form is in English and has not been tried with a screen reader.

## What is real and what is not

- **Real:** the gateway and its switch, the form, the sealing, the receipt and the state's reader. Tests run all of it,
  and the drill was walked in a browser on one computer.
- **A mock:** Login.gov. None of this has signed anyone in at Login.gov or its sandbox.
- **Never deployed:** all of it. The switch has not been tried in the Worker.
- **Not reviewed:** the sealing uses Node's own RSA-OAEP, AES-GCM and Ed25519. Nobody outside has looked at how they are
  put together.
- **Acted:** the prototype's version. Its form is choices to tap, its receipt is made up on the phone, and nothing is
  sent. Its header says it is a drill, because Utah has said its unemployment system
  [was not among those hit](https://www.ksl.com/article/51651174/utah-not-among-states-where-unemployment-systems-were-hacked-officials-say).
