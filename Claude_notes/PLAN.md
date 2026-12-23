# PLAN: build step 4, flight IDs, build profiles, New flight and switching aircraft

Status: approved by Rob and built Dec 22, 2026, with the suggested answer to both questions (now D19 and D20 in SPEC.md).
Spec: SPEC.md sections 5, 6, 8 and 14 (step 4). Steps 1 to 3 are built.

## What this step delivers
Steps 1 to 3 handle one flight's checklist. This step adds what sits around it: which aircraft is chosen, the flight's ID, the custom build profiles, and moving on to the next flight. Still no screens or storage.

Already settled: an unused ID takes the date it is first used, not the date you pressed New flight (your answer to O1, now D18 in SPEC.md).

## Questions for Rob (both answered: as suggested)
1. **Arming again without pressing New flight (O8).** You land, save Post-flight, swap batteries and forget New flight. If you clear Fly and check Armed again, the second flight goes in the log under the first flight's ID, and its times take over as the current ones.
   - Suggested: once a Post-flight entry has a landing time, Armed can't be checked again under that ID. The app offers New flight instead. This holds the rule that a flight is one takeoff to one landing.
   - Alternative: allow it, and rely on remembering New flight.
2. **Changing a build profile later (O9).** Builds change, and the spec only covers creating a profile.
   - Suggested: the name and gear toggles can be changed at any time. The 4-character code can be changed until the profile's first flight, then it's fixed, because old flight IDs contain it. No deleting in v1: a profile made by mistake can be renamed and reused until it has flown.
   - Alternative: profiles can't be changed at all. A changed build needs a new profile with a new code.

The rest of this plan uses the suggested answers.

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-5.3, 5.6 Numbers start at 01 each day, separately for each aircraft | Full; surviving a restart comes with storage in step 5 |
| AC-5.4 Pre- and post-flight entries share the flight ID | Full |
| AC-5.5 Every ID matches the pattern | Full |
| AC-5.7 A profile code already in use is refused | Rule and message; the form comes in step 7 |
| AC-5.8 New flight keeps the aircraft, clears three tabs, leaves Payload | Full, except the button |
| AC-5.9 Ask first when something is unsaved | When to ask, and that nothing changes until you confirm; the prompt comes in step 7 |
| AC-5.10 A mis-tap doesn't use up a number | Full |
| AC-6.7 Payload carries over, and the next entry repeats its times | Full |
| AC-8.7 New flight turns Flying again off | Full |

If you approve, I'll add criteria to SPEC.md for D18 and your two answers.

## Rules this plan fixes
The spec leaves these details open. Approving the plan approves them.

**Flight ID**
- Until it is used, the ID on screen is a preview: today's date and the next free number. The first successful Save or Armed makes it permanent, and it stays the same for that flight, even past midnight.
- A refused Save doesn't use up a number.
- Unchecking Armed after an aborted start keeps the ID. The number stays used, and re-arming continues the same flight.
- If you save Pre-flight one evening and fly the next morning, the ID keeps the evening's date, because the Save already used it.

**New flight and switching aircraft**
- Tapping the aircraft that's already chosen does nothing.
- Choosing Custom means choosing a build profile. Going from one profile to another counts as switching aircraft.
- The app also asks first when a landing time isn't logged yet, meaning Landed was tapped after the Post-flight Save. The spec only mentions the takeoff, but New flight would lose the landing time too. The same goes for unchecking Armed and Fly Reset.
- A calibration that isn't in the log yet doesn't make it ask, since Payload isn't cleared. That follows D14.

**Build profiles**
- The code is suggested from the first four letters or digits of the name, in capitals: "Hex v2" gives HEXV. A shorter name fills in what it can, and you type the rest.
- If the suggested code is taken, the app says which aircraft or profile has it, and you change it. It doesn't invent another.
- A profile needs a name, and two profiles can't share one, ignoring capitals.
- Changing the gear on the profile you're flying updates the rows straight away and doesn't start a new flight.

## Files
| File | Holds |
| --- | --- |
| `src/core/flightId.ts` | Building an ID, and finding the next free number |
| `src/core/profiles.ts` | Suggesting a code, and creating and changing profiles, with the reason when refused |
| `src/core/appState.ts` | Everything the app remembers: the chosen aircraft, the flight and its ID, the checklist, the profiles and the numbers used |
| `src/core/checklist.ts` | Changes: clear a flight while keeping Payload, and the landing-time rule above |
| `src/core/types.ts` | New types, and the aircraft and profile names on `Entry` |
| Tests | `flightId.test.ts`, `profiles.test.ts` and `appState.test.ts` (new), `checklist.test.ts` (extended) |

## Functions the screens will use
| Function | Does |
| --- | --- |
| `newAppState()` | First launch: no aircraft, no profiles, nothing used |
| `chooseAircraft(state, vehicle, profile?)` | Switches aircraft, clearing the flight and leaving Payload |
| `newFlight(state)` | Same aircraft, next ID, cleared flight |
| `mustAskFirst(state)` | Whether either of those would lose something |
| `currentFlightId(state, now)` | The permanent ID, or the preview |
| `tapRow(state, row, now)` | `toggleRow` from step 2, plus using up the ID when Armed is checked |
| `save(state, tab, entryId, now)` | `saveTab` from step 2, plus using up the ID and putting it on the entry |

`chooseAircraft` and `newFlight` don't ask by themselves. The screen calls `mustAskFirst`, shows the prompt, and only goes ahead if you confirm.

Each entry now also records the aircraft and profile names as they were when saved, so renaming a profile never changes old entries. The Sheet needs both in step 6.

## Tests to write first
Dates are made up, so no test waits for midnight.
1. The four example IDs in the spec come out exactly, and every ID matches the pattern. The same month and day in another year gives a different ID. (AC-5.5)
2. The first flight is 01 and the next is 02. 23:59 and 00:00 fall on different days, and the new day starts at 01. (AC-5.3)
3. The M300 and E400 each start at 01 on the same day, and so do two profiles. (AC-5.6)
4. Choosing E400, then M300, then E400 again gives the same E400 number. After a Save it is one higher, and the same after Armed. (AC-5.10)
5. A refused Save leaves the number unused. An aborted start keeps the ID.
6. New flight pressed at 21:00 and first used at 07:00 gets the morning's date and number 01. (D18)
7. A flight armed at 23:50 and saved at 00:20 has one ID on both entries. (AC-5.4)
8. New flight keeps the aircraft and Payload, and clears the other three tabs, the flight times and Flying again. The next Pre-flight entry repeats the calibration times. (AC-5.8, 6.7, 8.7)
9. The Fly warning is back after New flight, because the new flight has no saved Pre-flight.
10. It must ask first with an unsaved change on Pre-flight, one on Post-flight, a takeoff that isn't logged and a landing that isn't logged. It doesn't ask when all is saved, or when only the calibration isn't logged. (AC-5.9)
11. Armed is refused once a landing is logged under the ID, and works after New flight. (O8)
12. Suggested codes: "Hex v2" gives HEXV, "X-8 long" gives X8LO, "Hex" gives HEX.
13. A code is refused when it is taken by a profile or by M300, STRV or E400, is too short, or has other characters. A free code is accepted. (AC-5.7)
14. Changing a profile's gear changes its rows. Its code can be changed before the first flight and not after. (O9)
15. A renamed profile leaves the name on old entries as it was.

## Done when
The tests above pass, breaking the code on purpose is caught by a test, the full suite, `npx tsc --noEmit`, `npx eslint .` and a trial bundle for both phones are clean, and the output has been shown to Rob.

## Not in this step
Storage (step 5), Sheet rows (step 6), and the screens and prompts (step 7).

Known limit: used numbers live on the phone. If the app is deleted and reinstalled on a day you've already flown, that day's numbers start at 01 again. Step 8 could avoid this by reading the IDs already in the Sheet, so I'll raise it there.
