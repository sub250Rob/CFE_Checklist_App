# PLAN: build step 3, soak countdown and flight timer

Status: approved by Rob and built Dec 22, 2026, with the suggested answer to both questions (now D16 and D17 in SPEC.md).
Spec: SPEC.md sections 6, 8 and 14 (step 3). Steps 1 and 2 are built.

## What this step delivers
- The 10-minute soak countdown, and the lock that keeps calibration off until it finishes.
- The flight timer: takeoff, landing, and running past the planned time.
- A notification when the soak ends.
- The times themselves, copied into each saved entry.

Both timers are worked out from stored start times, never from a running counter, so they stay right when the phone sleeps or the app is closed. No screens or storage yet.

## Questions for Rob (both answered: as suggested)
1. **Losing a takeoff time by accident (O6).** Unchecking Armed clears the takeoff and landing times, and so does Fly Reset. You might uncheck Armed just because you've disarmed after landing, or brush it with a glove in flight. Either way the times are gone for good.
   - Suggested: the app asks "Clear the flight times?" first, whenever a takeoff is recorded that no Post-flight entry has yet. This is the same rule New flight already uses. An aborted start costs one extra tap.
   - Alternative: clear straight away, as the spec reads now.
2. **Forgetting to tap Landed (O7).** The timer keeps running, and Post-flight would save with no landing time.
   - Suggested: Post-flight warns when takeoff or landing isn't recorded, and Save still works, as with Payload. If you tap Landed after saving, Post-flight can be saved again so the time reaches the log, with a reminder until it does. The landing time is always the moment you tap, so a late tap logs a late time.
   - Alternative: no warning. The landing column is left empty.

The rest of this plan uses the suggested answers.

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-4.2 Payload and Fly Reset clear their timers | Full; the checks half was step 2 |
| AC-6.1 Remaining time comes from the stored start | Full |
| AC-6.2 Calibration is locked until the soak is done | Full, except the screen |
| AC-6.3 Right after switching tabs, backgrounding and relaunching | The arithmetic, and that the times survive being stored and read back. The real relaunch comes with storage in step 5 |
| AC-6.4 Notification when the soak ends | Scheduling and cancelling, tested with a stand-in. Hearing it on a phone waits for the screens in step 7 |
| AC-6.5, AC-6.6 Pre-flight entries carry Payload times, Post-flight ones don't | The entry; the Sheet columns come in step 6 |
| AC-8.1, AC-8.2, AC-8.5 Flight timer, overrun, Landed | Full, except the screen |
| AC-8.3 Post-flight entry carries takeoff and landing | The entry; the Sheet columns come in step 6 |

Recording the times in entries was listed under step 6. It moves here because this is where the times first exist. If you approve, I'll update SPEC.md to match and add criteria for your two answers.

## Rules this plan fixes
The spec leaves these details open. Approving the plan approves them.

**Soak**
- Tapping the soak row starts the countdown. The row checks itself at zero. Tapping it again does nothing, so a stray tap can't restart the soak. Payload Reset is the way to start over.
- The soak end time is the start plus 10:00, even if you calibrate later.
- Calibration is also locked if the soak was never started.
- Calibrating records the time. Unchecking it clears that time, and checking it again records a new one.
- The countdown never shows more than 10:00, even if the phone corrects its clock backwards when it finds signal.
- A new calibration after a Payload Reset counts as not yet logged, so the "Calibration isn't in the log yet" reminder shows until Pre-flight is saved again.

**Flight timer**
- Landed can only be tapped after Armed. Tapping it again undoes it and the timer carries on from takeoff, in case you hit it in the air.
- Gold starts once the time is past the plan: 25:00 on a 25-minute plan is not over, 25:01 is. It stays gold after landing if the flight ran over.
- With no planned time, the timer counts up and never turns gold.
- If Pre-flight was reset after its Save, the timer uses the planned time from that saved entry.

**Notification**
- The app asks permission the first time you start a soak. If you say no, the countdown still works and nothing else changes.
- It says the soak is done and calibration is unlocked. It shows even with the app open, since you'll probably be on Pre-flight.
- Payload Reset cancels it.

## New library
`expo-notifications`, Expo's own notifications package, installed at the version that matches this Expo release.
- **iPhone:** no extra setup beyond the permission prompt.
- **Android:** newer versions may deliver a notification late unless the app declares an exact-alarm permission. I'd add `USE_EXACT_ALARM`, which exists for timer and alarm apps and doesn't prompt the user. If the app ever goes on the Play Store, Google reviews its use.

## Files
| File | Holds |
| --- | --- |
| `src/core/timers.ts` | Soak time remaining, and the flight timer's elapsed time and overrun |
| `src/core/checklist.ts` | Changes: start soak, calibrate, Armed, Landed, the times in entries, and the new warnings |
| `src/core/types.ts` | The four stored times, and times on `Entry` |
| `src/core/catalog.ts` | The `lockedUntil` flag on calibration, now with a test |
| `src/notifications/soakAlert.ts` | Schedules one notification when a soak starts and cancels it when Payload is reset |
| `src/notifications/expoNotifier.ts` | The only file that talks to `expo-notifications` |
| `app.json` | The Android permission |
| Tests | `timers.test.ts` and `soakAlert.test.ts` (new), `checklist.test.ts` (extended) |

## Changes to step 2 code
Whether the soak is done depends on the time, so `toggleRow`, `tabRows` and `warnings` now take the current time as an argument. `saveTab` uses its saved time. Core still never reads the clock itself. The step 2 tests change only to pass a time in, plus any that check calibration, which now need a finished soak first.

Times are stored as plain timestamps. Step 6 turns them into local time with an offset for the Sheet.

## Tests to write first
All use a made-up clock, so none of them wait.
1. Remaining time is 10:00 at the start, 0:01 at 9:59, zero at 10:00, and still zero the next day. (AC-6.1)
2. A clock that moves backwards never shows more than 10:00.
3. Calibration is refused before a soak, refused at 9:59, and accepted at 10:00. (AC-6.2)
4. The soak row checks itself at 10:00, and tapping it during or after the soak changes nothing.
5. After 20 minutes with no taps, and after being stored and read back, the soak and flight times are right. (AC-6.3, 8.1)
6. Payload Reset clears the soak and calibration times. Fly Reset clears takeoff and landing. Neither touches the other. (AC-4.2)
7. Armed starts the timer, Landed stops it, a second tap on Landed resumes it, and unchecking Armed clears everything. Landed without Armed does nothing. (AC-8.1, 8.5)
8. Overrun at 25:00, 25:01, after landing, with no plan, and after Pre-flight is saved and reset. (AC-8.2)
9. The app must ask before clearing a takeoff that isn't logged, and not once a Post-flight entry has it. (O6)
10. Post-flight warns with no takeoff or no landing, and still saves. A late Landed allows another Save, with a reminder until then. (O7)
11. Pre-flight entries carry the soak start, soak end and calibration times, with the last two empty if the soak isn't finished. Post-flight entries carry takeoff and landing, and no Payload times. (AC-6.5, 6.6, 8.3)
12. A second calibration after a Payload Reset brings the reminder back.
13. Starting a soak schedules one notification for start plus 10:00. Other changes schedule nothing. Payload Reset cancels it. Permission refused schedules nothing and causes no error. (AC-6.4)

## Done when
The tests above pass, breaking the code on purpose is caught by a test, the full suite, `npx tsc --noEmit`, `npx eslint .` and a trial bundle for both phones are clean, and the output has been shown to Rob.

## Not in this step
Flight IDs, New flight and switching aircraft (step 4). Storage (step 5). Sheet columns, including how to round the actual flight minutes (step 6). The timers on screen and trying the notification on a phone (step 7).
