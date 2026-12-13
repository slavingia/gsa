# Working in this repo

This repo is a static page (`index.html`) with its images, textures and fonts under `assets/`, and a clickable prototype of the same concept. GitHub Pages serves it at https://slavingia.github.io/gsa/. It is a personal design concept, not an official Login.gov or GSA product. Keep the "Concept, sample data" mark on every screen image.

## The Expo prototype

- `expo/` is the app (Expo Router, routes in `expo/src/app/`). `prototype/` is its web build, committed so GitHub Pages serves it at `/gsa/prototype/`.
- After changing anything in `expo/`, run `npm run lint`, `npm run typecheck` and `npm run export:web` there, and commit the new `prototype/` with it. Then run `python3 scripts/check_web.py`: it taps and drags through the web build as both sample people, and fails on a console error, a failed request, or a card that ends up in the wrong place. For a focused run, use `python3 scripts/check_web.py --case navigation` or see `--help` for the other cases. Still run the whole check before committing.
- The app keeps the "Concept, sample data" mark on every screen. Do not add fields that ask for real personal details such as a Social Security number, a password or a sign-in code. Nothing in the app is typed: where a real version would ask for something, show a sample and say so, as the screens for adding a child and changing an address do.
- There are no dead ends. Every card opens, and every button and every row with a chevron leads somewhere. If a step cannot be built yet, leave its button out instead of having it say so.
- Use only sample names and records. The sample people, their cards and their records are in `expo/src/data.ts`.

### How the app is put together

- Every screen is a `Screen` (`expo/src/components/screen.tsx`). It draws the denim interior, the concept mark, the top bar and the pocket. It also handles short screens: under 800 points of usable height, a screen moves its title into the bar and its hint line into the scrolling content. Look at a new screen at 390 by 664, the size of a phone browser, as well as at 390 by 844.
- Keep the hint line above the pocket to one line, about 50 characters. Keep one button in the pocket where you can: a second one takes a row away from the content above it.
- Anything you can press is a `Tap` or a `Button` (`motion.tsx`, `glass.tsx`), not a bare `Pressable`, so it gives under the finger and answers with a sound and a haptic.
- Give every `Tap` a role and a name. Expose checked, selected, busy and disabled states on the control itself. Wrap related choices in a named `radiogroup`. A group has one tab stop, and the arrow keys move the choice. A locked button with an explanation can still point to its hint. A busy button ignores presses but keeps keyboard focus.
- `Screen` uses `FocusRegion` to hide inactive routes from readers and keyboards and return focus to the opener. Keep tab names and card IDs stable. The web tab list precedes the active panel in focus order and stays below the pocket on screen. Keep each pocket button the height of its visible strip so tabbing through cards cannot scroll them out of place.
- Springs, sounds and haptics come from `expo/src/feel/`. Use a `SPRING` preset and `feel(sound, haptic)` rather than new numbers. The Account screen has a switch for sound and one for haptics, and `feel` obeys them.
- Animate with Reanimated shared values. Write them with `.set()`: the lint rules reject assigning to `.value`. Leave out `entering` and `exiting` layout animations: they cannot be stepped with a fake clock, which is how the motion is filmed and checked.
- The cards tucked in the pocket are in `stack.tsx`. A tap opens one. A drag picks it up: it follows the finger, the others make room, and it tucks in where it is dropped or opens if it is carried out of the pocket. Their order is `order` in the store, so the card edges on other screens follow it. What a card shows on its face is in `expo/src/data.ts`, and `useCard` in the store fills in what depends on the person, such as how many children the Family card counts.
- Arrange cards in Account changes that same order with buttons. Use `moved` to put a card in a new slot. Only commit a drag on a successful drop. A canceled drag or a card carried out to open goes back into its own slot.
- The wallet draws the cards that are in `order`. It budgets space for the stack after the header, pocket and tab bar and shortens the big card when needed. Count a child’s claimable account as held only after approval. To add one, put it on the end of `order` and name it in `fresh` (see `addPass` and `addChild` in the store). When the wallet is back in view it opens again with the new card in the pocket, and that card catches the light once.
- A child's cards are `FamilyRow`s. An unclaimed account opens the request. Held cards open `family-record`, which reads the child from the wallet. Pass only the child's place on the list and the kind of card. Never show a Social Security number or an account number.
- A card whose holder chooses how much to show is a `DiscloseScreen` (`disclose.tsx`): the license, the passport and the parks pass. Give it the amounts as a list of `Mode`s. Each has the rows the holder reads, the lines the checker reads, and what stays in the wallet.
- A code goes on screen through `show()` in the store, which also logs the showing in Activity. The code screen (`present.tsx`) and the checker's side of it (`check.tsx`) read the same facts and expiry with `useShowing()`. The sample code cannot scan. It renews while displayed, but a check expires and hides the facts. The checker replaces the code so Done returns to the card. Clear the showing when the flow closes. Do not pass what is shown in the address of the screen.
- Use `cardholder(id, person)` for the name printed on a credential, on a phone copy and on the checker's side. The current name on the Verified person card can differ from the name still on a license.
- A request from an agency or app is a `RequestScreen` (`request.tsx`). Its `access` says how long the share lasts. Keep the term visible with the choices before approval. Its `id` matches its route and the person's `asks` in `data.ts`. An item marked `optional` can stay off. Close leaves a request open. Decline records the decision without sharing any items. On approval, Activity records only the selected items. Read the outcome with `useAnswer`.
- Sources that answer one after another, as in the records check for a child and the check for cards, use `useAnswers` and `Answers` in `checks.tsx`. Pass a count of zero until the check starts. Use the optional last-answer callback to commit a decision at the instant the final check appears, before a chime or a return to the previous screen.
- A card can be copied into the wallet that came with the phone (`phone-wallet.tsx`). The round button at the top right of a card's screen is `ToPhone` in `phone.tsx`. The agency in the card's `from` issues the copy, the copy is logged as a share that is still active, and ending it in Activity takes it back. Family holds the children’s cards and the tax refund is a payment. Neither can be copied.
- Read active phone copies and delegates from the Activity entries with `useCopies` and `useDelegates`. Each grant or copy has its own history entry. `useEnding` ends access at the tap and holds the old rows just long enough for the fold. Pass its `notice` to `Screen` to offer Undo above the pocket. It stays until another End or until the person leaves. Undo restores only the affected entries so a payment or another event that arrived in the meantime stays put.
- A tax refund is addressed to the Verified payee on the card. Sample amounts and masked accounts live on the person in `data.ts`. Use a `Row` with `checked` for a radio choice. A bank that cannot receive an instant deposit has a reason and no action. Keep it out of the selection and the store.
- Approval starts `RefundTransfer` beside the router. It runs `useAnswers` once, even if the person leaves the card, and the card reads progress through `Answers`. Only the final answer records a deposit in Activity. The receipt stays on the card until reset. Login.gov confirms identity. Treasury’s Fiscal Service sends over the Federal Reserve’s FedNow Service. Banks move the money.
- Real bank names and agency, bank and wallet marks may help people recognize a choice. Keep the name next to the mark, use a local asset, record its source and avoid implying endorsement. Keep bank details masked and fictional. A mark never replaces “Concept, sample data”.
- The steps of a flow replace one another (`router.replace`), and the last one goes back. That way Close or Done always lands on the screen the flow started from, whichever of several ways led into it.
- Gestures use `react-native-gesture-handler` hooks with `runOnJS: true`, so a callback can play a sound or open a screen. Write the hook's config as one object literal with no spread in it: the build rewrites that object and stops on a spread.
- A full-size card leans under a finger (`FullCard` in `cards.tsx`). In content that scrolls it keeps `tilt="side"`, which leaves up and down to the page. In a browser that only works because `touchAction` is also passed in the gesture's own config: this version of the gesture library drops the copy given to the detector. Keep both until the library is upgraded, and check with a touch screen, not a mouse.
- The sounds are synthesized by `expo/scripts/make_sfx.py` (`npm run sfx`). Change a recipe there instead of editing a WAV by hand.
- `asyncRoutes` is off in `app.json`. With it on, the web build fetches each screen's code on the first visit and shows a blank frame in the middle of the move.
- Textures go through `Texture` (`texture.tsx`, `texture.web.tsx`). On the web, an image background set to repeat draws its tile once and stops.

## Pull requests

Any PR that changes how a screen or the page looks puts before and after screenshots in the PR description itself, not only in the diff.

- Show each changed screen as a pair: before on the left, after on the right.
- Mark screens that did not exist before as new, and show them alone.
- Use images already in the repo, pinned to a commit so they never change:
  `https://github.com/slavingia/gsa/raw/<full commit SHA>/assets/screens/<name>.webp`.
  Before uses the base commit, after uses a commit on the PR branch. This form of address is the one that loads while the repo is private.
- Put them in an HTML table with `width="260"` on each image so two fit side by side.
- If a later push changes a screen again, update the after image in the description.
- Pictures made only for the PR, such as a crop of the page, go under `.github/pr/<PR number>/` and are pinned the same way.
- A still cannot show motion. A PR that changes how something moves also shows a short clip of that moment, as a GIF under `.github/pr/<PR number>/`.
- This repo began in another GitHub account, which no longer exists, and pull request numbers started again at 1 here. `.github/pr/old-repo/` holds the pictures from the pull requests there.
