# PLAN: build step 7, the screens

Status: part 1 approved by Rob and built Dec 22, 2026; he checked it on his iPhone and asked for four changes (keyboard covering low fields, missing row an inch lower, a red flash on it, larger note buttons). Part 2 is built too, and his iPhone check of it is still to do. Question 2 is answered: a read-only History page, opened from Setup (D28). Question 1 is answered: ask first (D27). Question 2 is open: Rob likes a History page and is deciding on it before part 2. The drawings (drone icons, grid, flight path) and `react-native-svg` move to step 8.
Spec: SPEC.md sections 3, 4, 5 to 8, 10, 11 and 14 (step 7). Steps 1 to 6 are built.

## What this step delivers
The real app: five tabs in navy, cream and gold, replacing the temporary check page. All the rules are already built and tested; this step puts them on screen.

It is built in two parts, so you can try the first on your iPhone before the second is built on top of it:
- **Part 1:** the look, the tab bar, Setup, Payload and Pre-flight, with Save.
- **Part 2:** Fly, Post-flight, the sync marks and the button for stuck entries.

Already answered (Rob, Dec 22): stuck entries get a button that sends them to the current Log Sheet after confirming (D25), and times look like `2026-12-22T14:05:09TZ-8:00` (D26, already built).

## Questions for Rob
1. **Should Payload Reset ask first? (O14)** It erases the soak and the calibration, and a new soak takes 10 minutes. The spec doesn't ask for a confirmation there.
   - Suggested: ask first once the soak has started. With only lens and SD card checked, it resets at once.
   - Alternative: never ask. One tap less, but a stray tap with gloves costs you the soak and the calibration.
2. **Which saved entries does the app show? (O15)** The spec asks for a gold mark on synced entries, but not where they're listed.
   - Suggested: Pre-flight and Post-flight each list the entries saved for the current flight, with the time and a gold mark once synced. Setup shows how many are waiting in total. Older flights are in the Log Sheet.
   - Alternative: also add a History screen with every entry on the phone. Useful with no signal, but it's one more screen to build and test.

The rest of this plan uses the suggested answers.

## The screens
```
 SETUP                          PRE-FLIGHT
+-----------------------------+ +-----------------------------+
| E400-261222-02              | | E400-261222-02        12/24 |
| [ M300   ] [ Striver Mini ] | | ! Payload not finished      |
| [ E400 # ] [ Custom       ] | | AIRFRAME                    |
|                             | | [#] Props: no damage   note |
| Build profile (Custom only) | | [ ] Motors: no damage  note |
|  Hex v2  HEXV    edit  +new | |     "nick on motor 3"       |
|                             | | ...                         |
| [ New flight ]              | | Planned time  [ 25 ] min    |
|                             | | General notes [          ]  |
| Log Sheet: not connected    | | [ Save ]          [ Reset ] |
| 2 entries waiting           | | Saved 14:05  synced *       |
+-----------------------------+ +-----------------------------+
| Setup Payload Pre  Fly Post | | Setup Payload Pre  Fly Post |
|       7:42  12/24 0/1  0/4  | |       7:42  12/24 0/1  0/4  |
+-----------------------------+ +-----------------------------+

 FLY                            POST-FLIGHT
+-----------------------------+ +-----------------------------+
| ! Pre-flight not saved      | | E400-261222-02          2/4 |
|                             | | ( ) Flying again            |
|           18:24             | | [#] Disarm confirmed   note |
|        of 25:00 planned     | | [#] Airframe and props ...  |
| [#] Armed                   | | General notes [          ]  |
| [ Landed ]        [ Reset ] | | [ Save ]          [ Reset ] |
+-----------------------------+ +-----------------------------+
```
Payload has the same layout as Pre-flight, with the countdown on the soak row and no Save.

## Rules this plan fixes
The spec leaves these details open. Approving the plan approves them.

Look
- **Colours are the ones on the check page:** navy `#0B1F3A`, cream `#F5EDD8`, gold `#C9A24B`. They sit in one file. If your card has exact codes, send them and I'll use those.
- **Text is never cream on gold**, because that is hard to read. Checked rows are gold with navy text.
- **The font is each phone's own mono font** (Menlo on iPhone), so there is no font to install.
- **Rows are at least 56 points tall**, bigger than Apple's 44-point minimum, for gloves. Text grows with the phone's text size setting.
- **The app draws its own "are you sure" boxes**, because the phone's own are white and blue.

Use
- **The whole row checks and unchecks it.** A separate note button at the right opens a text box under the row.
- **Save says why it can't save.** With rows missing a check or note, it says how many, outlines them in gold and scrolls to the first. With nothing new to save, it's dimmed.
- **A failed store is shown at once** and stays until the next change works.
- **With no aircraft chosen**, the other tabs say to choose one on Setup.
- **After a landing is logged**, Armed is replaced by a New flight button on Fly (D19).
- **The Payload badge shows the countdown** while the soak runs, then the count.
- **The app opens on Setup** each time, with your checks as you left them.

Google
- **Setup says "Log Sheet: not connected"** until step 8. Entries you save before then wait on the phone, and go to the first Log Sheet you connect (D21). That includes test entries.
- **The real app starts with its own empty storage**, so what you tapped on the check page doesn't carry over.
- **The stuck-entries button appears only when another Log Sheet is connected.** You can't see it on your phone until step 8; until then it's tested against the stand-in.

## New libraries
| Library | For |
| --- | --- |
| `react-native-safe-area-context` | Keeps content clear of the notch and the home bar |
| `expo-crypto` | Makes each entry's unique ID |
| `@testing-library/react-native` | Tests only: taps and reads the screens like a user |

The first is made outside Expo, but Expo recommends and version-matches it. All work in Expo Go. There is no navigation library: five tabs don't need one.

## Files
| File | Holds |
| --- | --- |
| `App.tsx` | Connects the phone's storage, clock, alerts and sync to the screens |
| `src/ui/theme.ts` | The three colours, text sizes and spacing |
| `src/ui/session.ts` | Runs each tap through core, stores it and updates the soak alert. Part 2 adds the sync |
| `src/ui/ChecklistApp.tsx` | The tab bar, badges and the current tab |
| `src/ui/tabs/` | One file per tab, plus the build profile form |
| `src/ui/parts/Page.tsx` | The scrolling page every tab uses; keeps the field being typed in above the keyboard |
| `src/ui/parts/` | Row, buttons, warning, confirm box, icons and frame |
| `src/ui/__tests__/` | One test file per tab, plus one for the whole flow |
| `src/storage/store.ts` | Gains `moveWaiting(from, to)` and the entries for one flight |
| `src/sync/syncer.ts` | Tells the screens when something has synced, including on a retry |

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-4.1 to 4.4 Rows, badges, Reset | On screen; the rules are built |
| AC-5.1, 5.2, 5.7 to 5.11, 5.13 Aircraft, profiles, New flight | On screen, including asking first and messages |
| AC-6.1 to 6.4, 6.8 to 6.10 Payload | On screen, with countdown, lock and warnings |
| AC-8.1, 8.2, 8.4 to 8.10 Fly and Post-flight | On screen |
| AC-10.1, 10.6 to 10.8 Save | On screen, with reasons and failures shown |
| Section 10.3 Gold marks and waiting count | Full, against the stand-in |
| AC-11.5 (new) Stuck entries | Full, against the stand-in |

## Tests to write first
They render the real screens with a real test database, a fake clock, and the stand-in for Google.

Part 1
1. Tapping a row checks it, tapping again clears it, and the badge follows. (AC-4.1)
2. Every tab but Setup has Reset, and Reset leaves the other tabs alone. (AC-4.2, 4.4)
3. Pre-flight Reset is dimmed with unsaved changes and works right after Save. (AC-4.3)
4. Each aircraft shows its own rows; Custom asks for a build profile first. (AC-5.1, 5.2)
5. The profile form fills in the code, offers exactly six toggles, and shows why a code is refused. (AC-5.7, 5.11, 5.13)
6. New flight and switching ask first with something unsaved. Cancel changes nothing. (AC-5.8, 5.9)
7. The soak counts down on the row and the badge; Calibrated is locked until zero. (AC-6.1, 6.2)
8. Payload Reset asks first once the soak has started. (O14)
9. Save with a row missing says how many and outlines it; a note fixes it. (AC-10.1)
10. A Save that can't be stored shows a message and no saved entry. (AC-10.8)
11. Closing and reopening shows everything as it was.

Part 2
12. Armed starts the timer; it shows the overrun after the planned time; Landed stops it. (AC-8.1, 8.2, 8.5)
13. Fly warns while Pre-flight is unsaved, and Armed still works. (AC-8.4)
14. Unchecking Armed and Fly Reset ask first when the times aren't logged. (AC-8.8)
15. Missing times warn on Post-flight and still save; a late Landed can be saved again. (AC-8.9)
16. After a logged landing, Fly offers New flight instead of Armed. (AC-8.10)
17. Flying again hides the two rows. (AC-8.6)
18. A saved entry gets its gold mark, and the waiting count drops, when it syncs, including on a retry.
19. A stuck Sheet is named with its reason and entries. Its button asks first, then moves only the waiting ones and sends them. (AC-11.5)
20. The whole flow: choose E400, soak, Pre-flight, Save, fly, Post-flight, Save, New flight.

## Done when
For each part: its tests pass, breaking the code on purpose is caught by a test, the full suite, `npx tsc --noEmit`, `npx eslint .` and a trial bundle for both phones are clean, and you've tried it on your iPhone in Expo Go.

## Not in this step
- **Step 8:** the drawings (drone icons, grid, flight path), signing in, creating or finding a Log Sheet, and really sending.
- **Step 10:** the app's own icon and opening screen. Until then they are Expo's.
