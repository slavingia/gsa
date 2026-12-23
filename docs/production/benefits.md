# Find benefits: the benefit finder in Login

A person picks what happened in their life, answers a few questions on the phone, and sees which federal benefits they may be eligible for, with a button to the agency’s own page for each. The life events, questions, rules, words and links are USA.gov’s, copied from the files its own benefit finder reads. The app adds nothing to them and decides nothing.

It is a design proposal. USA.gov, GSA, Login.gov and the agencies named have not seen it or agreed to it.

## Where it lives, and why before sign-in

| Door | Where |
| --- | --- |
| Opened cold | **Find benefits**, a link under **Sign in** and **Create an account** on the welcome |
| Signed in | **Find benefits** on the account page (the app adds the link; the server’s description is unchanged) |
| Arrived from the website by a link | Not offered. The person is in the middle of proving who they are |

It is reachable before sign-in because it needs nothing from a server: the rules are in the app, and the answers never leave the phone. That gives a person who installs the app a use for it on the first day, with no account, and it works with no connection. Requiring sign-in would tie a private, anonymous question (“my husband died, what is there for me?”) to an identity for no reason.

The flag is `benefitFinder`. The routes are `benefits`, `benefit-questions`, `benefit-results` and `benefit` in `expo/src/login/app/`; the rules and the store are in `expo/src/login/benefits/`. No route reads a parameter: the life event, the step and the benefit being read are in memory (`answers.ts`).

## Where the rules come from

| | |
| --- | --- |
| Source | The six files the live finder at https://www.usa.gov/benefit-finder fetches: `https://www.usa.gov/s3/files/benefit-finder/api/life-event/{death,disability,retirement}.json` and the same with `es_` in front for Spanish |
| Copy | `expo/src/login/benefits/usagov.json`, written by `expo/scripts/make_benefits.py`. It records the day of the copy and the SHA-256 of each file. **Never edit it by hand** |
| Copied on | 17 December 2026: 30 benefits for the death of a loved one, 21 for disability (22 in Spanish), 18 for retirement; 24 questions |
| How the rules are read | As the site’s own code reads them: [GSA/px-benefit-finder](https://github.com/GSA/px-benefit-finder) at commit `e1bb660`, `benefit-finder/src/shared/api/apiCalls.js`. `finder.ts` is a port of `DateEligibility`, `EligibilityByCriteria` and the three labels in `BenefitAccordionGroup`, and `finder.test.ts` carries that repository’s own date tables |
| What the script changes | Markup is taken out of sentences (`<p>`, `<strong>`). An answer is stored as its place in the question’s list, so the same answers read the same in English and Spanish. Nothing else |

**This replaces the source the concept used.** The concept’s finder (pull request #54) copied GSA-TTS/usagov-benefits-eligibility, whose last change was in January 2024. The site moved on from it; the live files are what USA.gov publishes today, so the production app copies those.

Not established: a licence. The px-benefit-finder repository has no licence file. The content is the work of a federal agency published on USA.gov; whether GSA wants it redistributed inside an app is GSA’s call.

### The three results

| USA.gov’s label | When |
| --- | --- |
| Likely eligible | Every rule of the benefit is met by an answer |
| More information needed | No answer rules it out, and at least one rule has no answer |
| Not eligible | An answer fails a rule |

**An unanswered question is never a no.** No question is required in the app (the site requires three: date of birth, marital status and, for a death, the relationship). A second tap on an answer clears it. A follow-up question is asked only after the answer that leads to it, and its answer is dropped if that answer changes.

### What the copy says about itself

The script prints, and the copy keeps in `source.notes`, the places where USA.gov’s own data cannot work. They are copied as they are, because correcting them would be editing an agency’s rules:

- Eight English and eight Spanish benefits have a rule on something their form never asks (a coal miner, a public safety officer). Such a benefit can never be “Likely eligible”; it stays under “More information needed”, on the site and here.
- The Spanish disability list has 22 benefits and the English one 21.
- COVID-19 funeral assistance is still in USA.gov’s list.

## Keeping it fresh

```
python3 expo/scripts/make_benefits.py --check --links   # what changed on USA.gov since the copy; does every agency page answer
python3 expo/scripts/make_benefits.py                   # take a new copy
```

The check exits 1 on a changed rule, a changed word or a page that fails. Run on 17 December 2026 from this Mac:

```
Copy of 2026-12-17; USA.gov today: death 30, disability 21, retirement 18 benefits, 24 questions
Nothing changed since the copy.
58 agency pages: 29 answer, 9 of them at a new address; 29 refuse a script and need a browser; 0 fail
```

The 9 at a new address are VA pages that redirect to `va.gov/family-and-caregiver-benefits/…`. The 29 that refuse a script are on ssa.gov, militarypay.defense.gov, dol.gov, fema.gov and tsp.gov, which answer 403 to anything that is not a person’s browser; **nobody has opened those 29 by hand.**

The first screen shows the day of the copy. A copy ships inside the app, so it is as old as the build: a release needs the check run first, and a rule that changes between releases is wrong in the app until the next one. Fetching the files at run time would fix that and would make the app call USA.gov; that is a decision, not built.

## A verified passport answers two questions

When the server accepts a passport chip read in this session, the app keeps two answers in memory: the date of birth, and “U.S. citizen or eligible non-citizen: yes” when both the nationality and the issuing state are USA. The question shows **From your passport** and the person can change either. A passport that is not from the United States answers only the date of birth. No passport says nothing about citizenship.

The chip gives a two-digit year. The app reads it as this century unless that day has not happened yet. A person over 100 will see the wrong year and can correct it.

This is a change to what the app holds: before, nothing from the chip outlived the post to the server. It is two values, in memory, gone when the app closes or the person taps **Clear your answers**. The trial build keeps neither.

## Privacy

- Answers are held in memory only. They are not written to the phone, not sent anywhere, not logged, and there is no analytics in the app to send them to.
- The finder makes no network request. The only thing that leaves is the person, when they tap **Visit va.gov**: the system browser opens the agency’s address, and the agency sees an ordinary visit with nothing from the app attached.
- Closing the app forgets everything.

## Opening an agency’s page (a rule exception that needs a yes)

The production rule is that the app opens no browser and shows an outside link as text. A benefit whose agency page cannot be opened is a dead end, and the page is not a Login.gov step. So the one button on a benefit opens that page in the phone’s browser, with `Linking.openURL`, under these limits (`visit` in `benefits/go.ts`, tested):

- only an `https` address on `.gov` or `.mil`, checked when the copy is made and again at the tap;
- only from the benefit screen, only on a tap, and the button says where it goes and that it opens the browser;
- no web view, no in-app browser, no `expo-web-browser`;
- if the phone cannot open it, the screen says so and shows the address as text.

## Languages

English and Spanish, by the phone’s language. The questions, benefits and labels in Spanish are USA.gov’s own. Not translated by anyone but this branch: about a dozen of the finder’s own lines (“Your answers stay on this phone.”, “From your passport”, the date error), which need a reviewer. **The rest of the app is English only**, so a Spanish speaker reaches a Spanish finder from an English welcome. Where USA.gov says a Spanish benefit’s page is in English, the button says “(en inglés)”.

## What has run where

| | |
| --- | --- |
| The rules | 17 tests against the copy and against px-benefit-finder’s own date tables (`npm test`) |
| The screens | A browser at 390×844 and 390×664, in English and Spanish, by `expo/scripts/finder.py`: the whole path, a wrong date, clearing, no answers, keyboard order |
| Large text | Simulated in the browser at 3.1 times, each text grown to the cap the app gives it. Not on a phone |
| A phone, a simulator, VoiceOver, TalkBack | **Never** |
| A passport’s answers | The function is tested. On a phone it has never run. In the browser it has not been walked end to end |
| Opening an agency page | The browser build asks for the right address. Never on a phone |
