# The door, rebuilt from first principles

Branch `login-door-first-principles`, on top of `15de6c5`. "Previous" means two commits: `e9d4870`, the door that was judged "still janky", and `15de6c5`, the same door with three fixes (the leaf's button not dimmed, denim in the gap, the leaf faded out over its last 18 degrees).

| | |
| --- | --- |
| `v3.gif` | The new door at real speed. A GIF cannot hold 60 frames a second, so this one was stepped at 50 Hz and every frame in it is a real one. The films are the reference. |
| `v3-sheet.png` | Every 60 Hz frame of the new door, from two frames before the home mounts. |
| `v3-compare.png` | `e9d4870`, `15de6c5` and the new door at the same times after the server's answer. |
| `v3-native-sheet.png` | Every display frame the iOS simulator showed during the new door. |
| `v3-native-keyboard-sheet.png` | The same, from a page with the keyboard up. |
| `v3-reduce-motion-sheet.png` | Reduce Motion: a cross-fade and no travel. |

Films, outside the repo: `~/Movies/login-door-v3.mp4` (real speed, 60 frames a second), `login-door-v3-slow.mp4` (a quarter of the speed), `login-door-v2-vs-v3.mp4` (the three builds side by side), `login-door-v3-native.mp4` and `login-door-v2-vs-v3-native.mp4` (iOS simulator).

`final-*.png` and `rejected-*.png` in this folder and `../door-opening.gif` still show the previous door.

## Why it felt janky

Each possible cause was tested separately. The short answer: no frame was being dropped. The motion and the cuts around it were the problem.

| Cause | Contributor | Evidence |
| --- | --- | --- |
| Frame time | No | Both previous builds hold 16.7 ms a frame in the browser at 1x, 4x and 6x CPU throttle, and `15de6c5` does on the iOS simulator's UI thread (tables below). The only long tasks are the commit that mounts the home (22 to 27 ms at 4x) and the one that removes the leaf (17 to 20 ms), and both fall outside the movement. |
| Rendering | Small | Only transform and opacity were animated, at 0.1 to 0.4 ms of script a frame on the web. One thing did show: the whole home was scaled, denim included, so its texture crawled against the still frame (mean change between frames in denim-only areas about 2 levels, peaks of 44 to 49 in `e9d4870` and 12 to 15 in `15de6c5`; now 0 once the leaf has passed). On a phone the leaf was also not one layer; that was not shown to cost anything on the simulator and is changed anyway. |
| Motion | Yes, most of it | A 60 ms hold and then one 800 ms ease in and out for everything. The free edge had moved 0.7 px by the seventh frame and 10 px by the twelfth, so the door seemed to ignore the answer. At the other end the leaf slowed to a stop on the screen (its last 35 px took 180 ms) while the home crept from 98.7% to 100% over 178 ms. Nothing had weight, nothing arrived. |
| Continuity | Yes | `e9d4870`: the leaf was the page in its waiting state, button dimmed, for the whole swing; the gap showed a near-black margin around the small home; the leaf ended as a sliver slowing into the side. `15de6c5`: the button jumped from dimmed to full in one frame as the door started, and the leaf lay over the home as a fading ghost for more than 200 ms. In both, the button dimmed in one frame at the tap. |
| Concept | Partly | A page turning about its own edge spends its last 30 degrees as a strip of squeezed text. The previous door spent about 400 ms there. The door is kept, but the person now walks through it, so the leaf passes out of view at 81 degrees while it is still moving. |
| The clips | Yes, for anyone judging from them | `../door-opening.gif` plays 60 Hz frames at 50 a second, so every sixth frame is missing. The simulator clip of `15de6c5` (`~/Movies/login-door-native.mp4`) has 28 frames a second. The app was smoother than either. |

The three fixes in `15de6c5` removed the dimmed leaf and the black gap, and added the one-frame flash and the ghost. They did not change the timing, so every finding about motion holds for both.

### Frame times

Browser: the production export in headless Chromium, 390 wide at 2x, in real time, the real account-creation flow. "Door" is from the home's mount to the home being usable. The gap is between animation frames inside that span.

| Build | Throttle, height | Door | Frames | Median gap | Longest gap |
| --- | --- | --- | --- | --- | --- |
| `e9d4870` | 1x, 844 | 897 ms | 54 | 16.7 ms | 16.7 ms |
| `e9d4870` | 4x, 844 (2 runs) | 888, 906 ms | 54, 55 | 16.7 ms | 16.8 ms |
| `e9d4870` | 6x, 664 | 916 ms | 54 | 16.7 ms | 16.8 ms |
| `15de6c5` | 1x, 844 | 894 ms | 54 | 16.7 ms | 16.8 ms |
| `15de6c5` | 4x, 844 (2 runs) | 887, 898 ms | 54 | 16.7 ms | 16.8 ms |
| `15de6c5` | 6x, 664 | 912 ms | 54 | 16.7 ms | 16.8 ms |
| New | 1x, 844 | 686 ms | 42 | 16.7 ms | 16.8 ms |
| New | 4x, 844 (3 runs) | 676, 681, 686 ms | 41, 41, 42 | 16.7 ms | 16.8 ms |
| New | 4x, 664 | 685 ms | 41 | 16.7 ms | 16.8 ms |
| New | 4x, 844, signing in | 681 ms | 40 | 16.7 ms | 16.8 ms |
| New | 6x, 664 | 701 ms | 42 | 16.7 ms | 16.7 ms |

An earlier run of the new door at 6x and 664 had one 33 ms gap at 662 ms, inside the commit that removes the leaf. The leaf has been out of sight for about 150 ms by then and the home is within a ten-thousandth of its final size (0.03 px at the corner of the screen), so nothing on screen changes in that frame. The compositor reports one frame not presented at that same moment in most runs of all three builds.

iOS simulator, time between UI-thread frames, read by a frame callback in a measurement build:

| Build | While the door moves | Before it moves |
| --- | --- | --- |
| `15de6c5` | 48 gaps, all 16.67 ms | 106.5 and 26.8 ms while the home mounts |
| New, four runs (two of the final commit) | median 16.67 ms; longest 16.7 to 22.7 ms, always the first step of the clock | one gap of 94 to 100 ms while the home mounts |
| New, keyboard up, three runs | all 16.67 ms | one gap of 108 to 119 ms |

The mount of the home blocks the phone's UI thread for about a tenth of a second. In the new door that always falls before the first movement, because the door waits for it.

## What changed, and why

1. **One clock.** A single shared value counts milliseconds, linearly, from 0 to 620. Every layer is a pure function of it (`hinge.ts`), so the door, the walk, the home, the shading and the pressed button cannot drift apart, and a late frame moves all of them together.
2. **The door has weight and leaves.** The angle follows three equal lags in a row, so position, speed and acceleration all start from zero, it is plainly moving by the third frame, and it is still turning at 120 degrees a second when it passes out of view. It never lands on the screen, so there is no sliver and no fade.
3. **The person walks through.** The leaf grows by 22% about its latch side as it turns, so the hinge moves off the left of the screen and the leaf passes by. The eye has one thing to follow: the bright free edge crossing from right to left, with the home growing behind it.
4. **The home arrives and settles.** Its contents come forward from 80% on a spring that is pulled, not released, so it also starts from rest. It reaches full size as the door clears, goes 1.4% past, and is exactly at rest when the clock ends.
5. **The wall does not move.** The home's denim is still from the first frame and only what stands on it comes forward (`Hall` in `door.tsx`, used by `chat.tsx`). The backing denim and the scaled wall are gone.
6. **No cut at the start.** The door waits until the home is laid out and has had two frames to paint (300 ms at most). The leaf is the page exactly as it was. The pressed button, which now eases to its dimmed state over 140 ms instead of jumping, lets go over the door's first 120 ms on the door's clock.
7. **The keyboard hands over.** On a phone the door starts as the keyboard finishes leaving: 0.6 of its slide time after it begins to go. Waiting for the system to say it had gone left 208 ms of nothing; this leaves 66 ms.
8. **Nothing heavy in the move.** The mail join and every other request start as the door finishes (the first one 672 to 696 ms after the home mounts in the runs above, each within 6 ms of the door's end). The composer takes no focus. Focus lands on the home when the door has cleared.
9. **Nothing left behind.** At 620 ms the leaf, the dim and the shadow are unmounted in a frame where no pixel changes. The door's layers are removed (on the web 109 elements become 67, the same as the home has without a door, and none keeps `will-change`). In the browser and on the simulator a screenshot of the home after the door equals, pixel for pixel, one of the same home reached again from another page with no door. One thing does stay until the person next leaves the home: an identity `scale(1)` on the wrapper inside the home's denim.

## The motion, exactly

`t` is the clock in milliseconds. `L(x) = 1 - e^-x (1 + x + x²/2)` is three equal lags.

| Layer | Rule | Values at 390 wide |
| --- | --- | --- |
| Door angle | `100° · L(t / 103)`, drawn up to 89° | 7.5° at 100 ms, 31° at 200, 56° at 300, 74° at 400; fastest 263°/s at 206 ms |
| Walk | leaf scale `1 + 0.22 · L(t / 125)` about the latch side | 1.05 at 200 ms, 1.10 at 300, 1.15 at 446 |
| Camera | in front of the hinge, 4 widths away | free edge at `hinge + scale · cos a · 4 / (4 + sin a)` of the width |
| Free edge | from the three rows above | moved 0.1, 0.8, 2.4, 5.2, 9.6, 15.7 px after frames 1 to 6; fastest 22.5 px a frame; off the left side at 446 ms (80.6°) at 14.8 px a frame |
| Home | 80% to 100%: a 260 ms steady pull, starting at 60 ms, through a spring of 18 rad/s and damping ratio 0.5; the last 140 ms bring what is left of the ring to zero | 85% at 200 ms, 94% at 300, 100% at 383, 101.4% at 450, 100.2% at 550, exactly 100% at 620 |
| Shade on the leaf | `0.7 · (1 - cos a)` | 0.10 at 200 ms, 0.31 at 300, 0.59 as it leaves |
| Rim on the free edge | 2 px, in over the first 12° | |
| Shadow on the home | beside the free edge, `0.55 · sin a`, gone as the edge nears the side | |
| Dim over the home | 0.42, lifted as the home is uncovered | 0.35 at 200 ms, 0.16 at 300, 0 as the leaf goes |
| Pressed button | from where its dimming had got to, back to full over 120 ms (smoothstep) | 0.62 of the dimming left at 50 ms, none at 120 |
| Sound and haptic | one of each as the clock starts | |

The surfaces are still: every shade above depends only on where the door is.

Before the clock: the home mounts under the leaf, hidden from touch and from screen readers. The door starts when the home has been laid out and two animation frames have passed, or after 300 ms; with the keyboard up, also not before `0.6 ×` the keyboard's slide time after it starts to leave (400 ms at most).

Reduce Motion: no clock. The leaf fades out linearly over 180 ms over a home that is already full size, undimmed and still. The sound and the haptic are the same.

## One implementation, three platforms

The turn is the only 3D transform. It is `[perspective, rotateY]` on a wrapper twice the page's width whose centre is the hinge; the walk is a plain 2D translate and scale on the view outside it.

- **iOS.** React Native multiplies the transform list into one matrix on the layer, and a layer flattens its children, so the turning wrapper is composited as one picture. The page is rasterized once for the move (`shouldRasterizeIOS`) inside a 1 px transparent frame so its turned edges are smooth. Ran on the simulator.
- **Android.** React Native takes the matrix apart into a rotation, a scale, a translation and a camera distance about the view's centre. A turn about an edge, mixed with scales in the same list, is not sure to survive that, which is why the wrapper is centred on the hinge and carries nothing but the turn. The page is drawn to a hardware texture for the move (`renderToHardwareTextureAndroid`). Written to this rule, never run.
- **Web.** The same list becomes a CSS transform, and without `preserve-3d` children are flattened as on iOS. `will-change` is set only while the door moves. Reanimated's web side runs on the main thread, at 0.1 to 0.5 ms a frame here.
- **Stacking.** No platform sorts these siblings by depth: all three paint in tree order (home, dim, shadow, leaf). The leaf is hidden once its edge is off the screen and is never drawn past 89°, so its back is never shown and nothing depends on back-face rules.

## What ran where

The browser films and sheets are stepped: the real export runs the real flow against the mock with its clock advanced one frame at a time (60 Hz, 240 Hz for the slow film, 50 Hz for the GIF), so every frame is exactly what the app draws at that time and none can be dropped. Whether frames drop in real time is what the tables above measure. The simulator film puts each display frame the recorder captured on a grid of 60 a second.

- **Browser, in real time:** the frame-time table, at 390 by 844 and 390 by 664, creating an account and signing in. A slow server (150 ms added to every request) changed nothing in the door. The door played once: not on the way back from Profile or Memory, and again after signing out and in. The home after the door was pixel-identical to the home reached again from Profile.
- **iOS simulator:** not a native build; there was not enough free disk. The new JavaScript was put into the test app that was already installed, with the documented local ad hoc signature. The door was started by a launch argument in a measurement-only build, because the simulator cannot be tapped from a script. Seen there: every display frame of the door (40 for 620 ms), the frame times above, the leaf on its first frame equal to the page before it (largest difference 2 levels in 255), the free edge where `edge()` says to the pixel at two stops, the keyboard hand-over, the final home equal pixel for pixel (below the status bar) to the same home reached again from another page, and no door on that return.
- **Not verified on a phone or simulator:** a real tap through sign-in, a page whose main button is docked above the keyboard, Reduce Motion, where VoiceOver focus lands, the sound and the haptic, and anything on Android or on a physical phone.

## Rejected

- **The previous door, kept.** Its one ease in and out is both the dead start and the creeping end, and a shorter one has the same shape.
- **Walking through the middle** (leaf grows 40% about the centre of the screen). The growth pushes the free edge right while the turn pulls it left, so the gap opens late and the page seems to swell first.
- **Sliding the leaf aside as it turns** (16% and 20% of the width, no growth). A hinge that travels sideways reads as a panel, not a door.
- **A longer step** (leaf grows 70% about the centre). The page balloons, and its text is a stretched picture by the time it leaves.
- **The whole home scaled over a backing denim.** Two denims at different sizes: the moving one crawls and its edge shows as a seam.
- **The home on a spring that is simply released.** It starts at full acceleration, so the home lurches on its first frame. A test now fails if the home's speed jumps at the start or anywhere after.
- **The home held back and released late.** It read as a second animation after the door, not one move.
- **The same door a step slower and a step faster** (the door's lag 116 and 93 ms against 103). By eye from the films: the slower one drags at the sliver, the faster one leaves too little door to see.
- **The button's dimming on its own timer.** On a phone it jumps across the tenth of a second in which the home mounts.
- **Waiting for the keyboard to report that it had gone.** 208 ms in which nothing moves.
