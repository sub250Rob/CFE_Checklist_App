# PLAN: build step 2, checking, Reset, Save rules, Payload warning and Flying again

Status: approved by Rob and built Dec 22, 2026, with the suggested answer to both questions (now D14 and D15 in SPEC.md).
Spec: SPEC.md sections 4, 6, 8, 10 and 14 (step 2). Step 1 is built; its row list now lives in `src/core/catalog.ts`.

## What this step delivers
Pure code that holds one flight's checklist and applies the rules for changing it: what a tap does, when Reset is allowed, when Save is allowed, and what a Save records. No screens, storage, clock or network yet.

## Questions for Rob (both answered: as suggested)
1. **Payload finished after Pre-flight is saved (O4).** The soak takes 10 minutes, so you may save Pre-flight first and calibrate after. The saved entry then has no calibration in it.
   - Suggested: let Pre-flight be saved again, and show a reminder such as "Calibration isn't in the log yet". This doesn't lock Pre-flight Reset or trigger the unsaved-changes warning, so clearing Payload at a new site won't nag you.
   - Alternative: do nothing. The log shows that flight as uncalibrated, unless you change something on Pre-flight and save again.
2. **Pressing Save twice (O5).** Each Save adds a row to the Sheet.
   - Suggested: Save turns off until something changes, so a double tap with gloves can't log the same entry twice.
   - Alternative: every press adds a row.

The rest of this plan uses the suggested answers.

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-4.1 Tap checks and unchecks; the count updates | Rule and count; the badge on screen comes in step 7 |
| AC-4.2 Payload and Fly Reset clear their checks | Checks only; clearing the timers comes in step 3 |
| AC-4.3 Log-tab Reset is off while a change is unsaved, on after Save | Full, except the button on screen |
| AC-4.4 Reset on one tab never changes another; Setup has none | Full, except the screen |
| AC-6.8 Unfinished Payload warns, Save still works | Full, except the screen |
| AC-8.4 Fly warns until Pre-flight is saved; Armed still works | Full, except the screen |
| AC-8.6 Flying again hides the cleaned and packed rows | Full, except the screen |
| AC-10.1 Save needs a check or a note on every row | Full |
| AC-10.6 Saving again after a change makes a second entry | Full; writing it to the phone comes in step 5 |

## Rules this plan fixes
The spec leaves these details open. Approving the plan approves them.
- **Unsaved** means the tab differs from its last Save, or from blank if it was never saved. Undoing a mis-tap makes it saved again.
- **Reset** on a log tab clears checks, notes, the general note and planned minutes. Post-flight Reset also turns Flying again off. A Reset after a Save leaves the saved entry alone.
- **Count** is checked rows out of visible rows. A row with only a note still counts as not done.
- **Notes** made only of spaces count as no note. Checking a row keeps its note, and the note is saved with it.
- **Planned mission time** is done when it holds a whole number of minutes above zero. Tapping the row doesn't check it. Left blank, it needs a note like any other row.
- **Fly warning** shows when Pre-flight was never saved for this flight, or has changed since its last Save. Saving and then resetting Pre-flight doesn't bring it back.
- **Flying again** only hides the two rows. Turning it off brings back whatever was checked on them. Hidden rows aren't counted or saved.

## Files
| File | Holds |
| --- | --- |
| `src/core/checklist.ts` | The checklist and the functions below |
| `src/core/types.ts` | New types: `Checklist`, `Entry`, `EntryRow` |
| `src/core/catalog.ts` | Two small additions: `hiddenWhenFlyingAgain` on the cleaned and packed rows, and a marker that planned time is typed in, not tapped |
| `src/core/__tests__/checklist.test.ts` | Tests |

## Functions
Each one takes a checklist and returns a new one. None of them changes its input or reads the clock.

| Function | Does |
| --- | --- |
| `newChecklist()` | A blank checklist |
| `toggleRow`, `setNote`, `setGeneralNote`, `setPlannedMinutes`, `setFlyingAgain` | One change each |
| `tabRows(checklist, aircraft, tab)` | The rows to show, each with checked and note, plus the done and total counts |
| `canReset`, `resetTab` | Whether Reset is allowed, and doing it. A refused Reset changes nothing |
| `saveTab(checklist, aircraft, tab, stamp)` | Either the new checklist and an `Entry`, or the rows that still need a check or a note |
| `warnings(checklist, aircraft)` | Which of these apply: Payload unfinished, calibration not in the log yet, Pre-flight not saved |

- `aircraft` is the vehicle plus its build profile, if it has one.
- `stamp` is the entry ID, flight ID and saved time, passed in by the caller. Tests use fixed values. Real flight IDs arrive in step 4.
- An `Entry` copies its rows, labels and notes at the moment of saving, so later changes can't alter it. A Pre-flight entry includes the Payload rows, so a second Save can record a late calibration. Payload times join it in step 6.

## Tests to write first
1. Tapping an unchecked row checks it, tapping again clears it, and the count follows. (AC-4.1)
2. Reset on each of the four tabs clears that tab and leaves the other three as they were. (AC-4.2, 4.4)
3. Log-tab Reset is refused with a check, note, general note or planned time unsaved, and allowed straight after Save. Undoing the change also allows it. (AC-4.3)
4. Save is refused with one unchecked row and no note, naming that row. A note of spaces is still refused, and a real note is accepted. (AC-10.1)
5. Planned time: blank, zero and 12.5 aren't done; 25 is. (AC-10.1)
6. Unchecked Payload rows warn and never block Save. The warning goes when all are checked. (AC-6.8)
7. The Fly warning shows before the Pre-flight Save and goes after it, and Armed can be checked either way. (AC-8.4)
8. Flying again hides exactly the cleaned and packed rows, and Post-flight saves without them. Turned off, they need a check or note again. (AC-8.6)
9. Save, change a note, save again: two entries with the same flight ID and phase, different entry IDs and a later saved time. The first entry is unchanged. (AC-10.6)
10. A second Save with no change makes no entry. (O5)
11. Calibrating after the Pre-flight Save shows the reminder and allows another Save. Reset stays allowed. (O4)
12. A row the aircraft doesn't show is never counted, required or saved. Tested with the M300, which has no flotation row.

## Done when
The tests above pass, breaking the code on purpose is caught by a test, the full suite, `npx tsc --noEmit` and `npx eslint .` are clean, and the output has been shown to Rob.

## Not in this step
The soak countdown, its lock on calibration, and the flight timer (step 3). Flight IDs, New flight and switching aircraft (step 4). Storage (step 5). Sheet rows (step 6). Screens (step 7).

For step 3 to handle: the flight timer needs the planned time even if Pre-flight has been reset after its Save.
