# Test harness notes

Goal: every acceptance criterion in SPEC.md has a test that comes back pass or fail, so Claude Code can check its own work without Rob watching.

## Layers
1. Unit tests (pure core, fastest, run everywhere including cloud Linux sessions)
   - Vehicle filter: reads from `config/vehicles.json` (tests load a fixture copy and also the real file); flipping one value in the fixture changes the visible items; a malformed file throws a clear error; each vehicle shows exactly its matrix items; the E400 and M300 show their vendor command link and sensor check boxes and never the RFD, ELRS, Gyro, Accel or Compass boxes, while the Striver Mini shows the reverse; custom profile shows the always-on rows plus toggled gear; optional items hidden when not fitted; the M300 shows RTK but no seals, flotation, recovery beacon or GPS-loss rows, and the other three show all four.
   - Custom build toggles: exactly six toggles are offered (RFD, ELRS, ADS-B out, RTK, extra payload control, live camera); profile save and load round-trips; an unknown item ID in an old profile is ignored, not a crash.
   - Soak lock: calibration row refused at 9:59 elapsed, allowed at 10:00; Payload Reset clears the soak.
   - Reset per tab: Payload, Pre-flight, Fly and Post-flight each clear only their own checks; Setup has no Reset; Reset on one tab leaves every other tab unchanged.
   - Save-before-Reset: log-tab Reset refused while dirty, allowed after Save; Save works with no network.
   - Unchecked-needs-note: Save refused with an unchecked item lacking a note; accepted with a note; whitespace-only note counts as no note; unchecked Payload rows never block Save.
   - Payload warning: shown while any Payload row is unchecked, gone when all are checked; Save works either way. Calibrating after the Pre-flight Save shows a reminder and allows another Save, with Reset still allowed.
   - Payload carry-over: checks and times are unchanged after New flight, a vehicle switch and a date change; the next Pre entry repeats the same times.
   - Save again: a change after Save makes a second entry with the same flight_id and phase, a new entry_id and a later saved_at; the first entry is unchanged. Save with nothing changed makes no entry.
   - Flying again: hides the cleaned and packed rows and Save works without them; off, they need a check or note; New flight turns it off.
   - New flight and vehicle switch: clear Pre-flight, Fly and Post-flight only; ask first when a log tab has unsaved changes or a takeoff or landing isn't in a Post entry; cancel changes nothing. After a logged landing, Armed is refused until New flight.
   - Flight ID: matches AIRCRAFT-YYMMDD-NN for M300, STRV, E400 and a profile code; same month and day in another year gives a different ID; NN starts at 01 and increments per code; each aircraft keeps its own counter on the same day; counter resets at local midnight (23:59 vs 00:00); counter survives an app restart; an unused number is given out again after a vehicle switch, and a Save or Armed uses it up.
   - Profile codes: prefill from the name ("Hex v2" gives HEXV); a short name gives a short code for the user to finish; a duplicate code (another profile, or M300, STRV, E400) is refused; an edited free code is accepted; codes are uppercase letters and digits only; name and gear can change at any time, the code only until its first use.
   - Log entry builder: Inspections row and Items rows match the schema in SPEC.md 10.5 exactly; checked and total leave out Payload rows. Pre rows carry lens_clean, sd_installed, soak_start_at, soak_end_at and calibrated_at (empty when the soak hasn't finished); Post rows carry none of them; Payload items appear in the Items tab under group Payload for Pre rows only; Post rows carry takeoff_at, landing_at, planned_min and actual_min; Pre and Post rows for one flight share a flight_id; relabelling a catalog item changes the label on new rows only and never the item_id.
   - Fly warning: shown while Pre-flight is unsaved, gone after Save; Armed works either way.
2. Timer tests with a fake clock
   - Inject a clock object; tests move it forward instead of waiting.
   - Cover: tab switch, background for 20 minutes then resume, app relaunch from stored timestamps, Armed starting the flight timer, unchecking Armed clearing it, Landed stopping it, overrun state on the flight timer, Fly Reset.
   - Soak-end notification: with the notifications module mocked, starting the soak schedules one notification for start plus 10:00; Payload Reset cancels it.
3. Outbox and sync tests with a fake Sheets client
   - The fake keeps rows in memory and can be told to fail: before write, after write but before reply, timeout, or auth expired.
   - Cover: idempotent entry IDs (write-then-fail-then-retry gives one row), retry with backoff, ordering A, B, C, queue survives restart, waiting count and synced mark, and a simulated network-up event starting sync with no user action.
   - Account selection: two fake accounts, each with its own fake Sheet. Entries saved under account A still sync to A's Sheet after switching to B; a refused sign-in on one account leaves the other working. On a fresh install, the fake lists the account's app-made Sheets; reconnecting appends without changing old rows.
   - After a lost reply: nothing sent for 3 minutes, even after a restart. A missing tab or header sends nothing to that Sheet and names what is missing.
   - Tests run in California time (`jest.timezone.js`), so dates and offsets are the same on every computer.
   - Never call the real Google API in automated tests.
4. Component tests for the tab flow
   - Render each tab with test data; tap rows, Reset, Save; check badges and disabled states.
   - Runs in the same test runner as unit tests (Jest + React Native Testing Library), so it also works in cloud sessions.
5. End-to-end
   - Tool: Maestro. Android emulator runs on any OS; the iOS simulator needs a Mac.
   - One happy-path flow on both: pick E400, start soak, check Pre-flight, Save offline, Fly, Post-flight, Save, go online, see synced marks.
   - Real Google sign-in and the real Sheet are checked by hand on the phone with a throwaway Sheet, once with the UCSC account and once with a personal one. Also by hand: reinstall and reconnect to the same Sheet, and find a Sheet made on the iPhone from the Android build.

## How Claude Code should run them
- Before saying a feature is done: run the tests for that feature, then the full suite, then the typecheck, and paste the commands and their output.
- Write the failing test for an acceptance criterion first, then the code.
- Enforcement: a Stop hook in `.claude/settings.json` that runs the typecheck and tests and sends Claude back if either fails, and a deny rule so Claude can't read the folder holding Google credentials. Add these when the repo is created.
- For review, ask a subagent to check the diff against SPEC.md acceptance criteria and report missing tests, skipping style.

## Suggested first prompt in Claude Code
"Read SPEC.md and TESTING.md, then write PLAN.md for build step 1 from SPEC.md section 14, listing the acceptance criteria it covers and the tests you'll write first. Don't write app code until I approve the plan."

## Acceptance criteria to tests
| Criteria | Where they're tested |
| --- | --- |
| AC-4.1 | Component tests: tap rows, badge count |
| AC-4.2, 4.4 | Unit: Reset per tab; Soak lock; Timer tests (Fly Reset); component test that Setup has no Reset |
| AC-4.3 | Unit: Save-before-Reset; component tests for disabled Reset |
| AC-5.1, 5.2, 5.11 | Unit: Vehicle filter; Custom build toggles |
| AC-5.3 to 5.7 | Unit: Flight ID; Profile codes; Log entry builder (shared flight_id) |
| AC-5.8, 5.9 | Unit: New flight and vehicle switch; component test for the confirmation |
| AC-5.10, 5.12 | Unit: Flight ID (unused number, re-dating) |
| AC-5.13 | Unit: Profile codes |
| AC-6.1 to 6.3 | Timer tests with a fake clock; Unit: Soak lock |
| AC-6.4 | Timer tests: soak-end notification |
| AC-6.5, 6.6 | Unit: times in entries (step 3); Log entry builder (step 6) |
| AC-6.7 | Unit: Payload carry-over |
| AC-6.8, 6.9 | Unit: Payload warning |
| AC-6.10 | Timer tests with a fake clock |
| AC-8.1, 8.2, 8.5 | Timer tests with a fake clock |
| AC-8.3 | Unit: times in entries (step 3); Log entry builder (step 6) |
| AC-8.4 | Unit: Fly warning |
| AC-8.6, 8.7 | Unit: Flying again |
| AC-8.8 to 8.10 | Unit: Flight times (ask before erasing, missing times, late Landed) |
| AC-9.1, 9.2 | Unit: Vehicle filter (fixture flip, malformed file) |
| AC-10.1 | Unit: Unchecked-needs-note |
| AC-10.2, 10.4 | Outbox and sync tests (network-up, ordering, restart) |
| AC-10.3 | Outbox and sync tests (write-then-fail-then-retry) |
| AC-10.5 | Unit: Log entry builder (relabel) |
| AC-10.6, 10.7 | Unit: Save again |
| AC-10.8 | Storage tests on a real SQLite database (Node's built-in one) |
| AC-11.1 to 11.4 | Outbox and sync tests: account selection |
| AC-11.5 | Storage tests; component test for the button (`src/ui/__tests__/syncing.test.tsx`) |
| AC-11.1 to 11.4, 11.6 on screen | Component tests: `connecting.test.tsx`; Unit: Flight ID (numbers read from a Log Sheet) |
| Google's requests and answers | `googleSheets.test.ts` (a stand-in for `fetch`), `googleAccount.test.ts` (a stand-in for the sign-in library) |
| D28, D29 | Component tests: `history.test.tsx`, `scrolling.test.tsx`. Keyboard and scrolling are also checked by hand on a phone |
| Whole flow | End-to-end happy path on Android emulator and iOS simulator |
