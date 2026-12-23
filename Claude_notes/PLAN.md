# PLAN: build step 6, Sheet rows and sync

Status: approved by Rob and built Dec 22, 2026. Question 2 is answered as suggested (D24). Question 1 is still open, so `store.moveWaiting` (test 19) is left out until Rob chooses.
Spec: SPEC.md sections 10, 11 and 14 (step 6). Steps 1 to 5 are built. Rob's iPhone check of step 5 passed.

## What this step delivers
- Each saved entry is turned into its Google Sheet rows: one on the Inspections tab, and one per checklist row on the Items tab.
- Waiting entries are sent in order, without duplicates, and retried when something fails.
- All of it runs against a stand-in for Google. Nothing contacts Google until step 8.

Already answered (Rob, Dec 22; now D23): on a Pre row, `checked` and `total` count the Pre-flight rows only, because Payload has its own columns.

## Questions for Rob
1. **Entries whose Sheet is gone (O12).** An entry keeps the Sheet it was saved under. If you delete that Sheet, or lose access to its account, its waiting entries can never be sent.
   - Suggested: the app says which entries are stuck and lets you send them to the Sheet you're using now, after you confirm. It never moves them by itself. This adds one storage function now and a button in step 7.
   - Alternative: they wait forever. They stay on the phone, but never reach a Sheet.
2. **Syncing while the app is closed (O13).** iPhone and Android decide for themselves when a closed app may run, so it could be hours, or never.
   - Suggested: sync only while the app is open: when you open or return to it, after each Save, and when the network comes back. If you leave the beach with entries waiting, they go the next time you open the app with signal.
   - Alternative: also ask the phone for background time. It adds a library and more testing on phones, and still can't promise when it runs.

The rest of this plan uses the suggested answers.

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-6.5, 6.6, 8.3 Payload and flight times | The Sheet columns; finishes these |
| AC-10.2 An entry saved offline syncs when the network returns | Full, while the app is open (question 2) |
| AC-10.3 A lost reply followed by a retry leaves one set of rows | Full |
| AC-10.4 Entries arrive in order A, B, C | Full |
| AC-10.5 Relabelling an item changes only new rows | Full |
| AC-11.1 Queued entries go to the Sheet they were saved under | The sending half; signing in is step 8 |
| AC-11.2 One account's refused sign-in leaves the other working | The sending half; the sign-in message is step 8 |

SPEC.md section 14 put all of AC-11.x here. AC-11.3 (finding an app-made Sheet after a reinstall) moves to step 8, along with creating the Sheet, because both depend on the real sign-in.

## Rules this plan fixes
The spec leaves these details open. Approving the plan approves them.

What the rows contain
- **Times are text**, like `2026-12-22T14:05:09-08:00`, in the time zone the phone is in when it syncs. They sort correctly, but Sheets won't treat them as dates in a formula without converting them.
- **`actual_min` has one decimal** (24.6), and is empty if takeoff or landing is missing. `planned_min` is written as typed.
- **`lens_clean` and `sd_installed` are yes or no** on Pre rows, and empty on Post rows.
- **The unchecked-items column** lists each unchecked row with its note, one per line. Unfinished Payload rows aren't in it; they show in their own columns and on the Items tab.
- **Notes are always plain text**, so one that starts with "=" doesn't become a formula.

Your own changes to the Sheet
- **Columns are found by their header name**, so you can add or move columns. If a tab or header the app needs has been renamed or removed, it sends nothing to that Sheet and says what's missing.
- **A row you delete in the Sheet isn't sent again** once the app has marked it synced.

Sending
- **An entry can't be half-written.** Both tabs' rows go in one request, which Google applies completely or not at all.
- **Order is kept within each Sheet.** If one entry fails, later ones for that Sheet wait behind it. Other Sheets carry on.
- **Retries wait longer each time:** 10 seconds, doubling up to 5 minutes. Opening the app, a Save or the network returning tries again at once. A refused sign-in or a problem with the Sheet isn't retried on the timer, because waiting won't fix it.
- **After a lost reply, that Sheet waits 3 minutes**, whatever else happens, then checks which IDs are there before sending again. Google may still be working on the first request, for up to 3 minutes, and sending sooner could add the entry twice. The time of sending is stored, so closing the app doesn't skip the wait.

## New library
`expo-network`, Expo's own package, to notice when the network returns. It works in Expo Go and doesn't ask the user for permission.

## Files
| File | Holds |
| --- | --- |
| `src/core/sheetRows.ts` | Turns an entry into its rows, and lines them up with the Sheet's headers |
| `src/sync/sheetsClient.ts` | The two things sync needs from Google, and the kinds of failure |
| `src/sync/testing/fakeSheets.ts` | The stand-in: Sheets in memory that can be told to fail |
| `src/sync/syncer.ts` | What to send, in what order, and when to retry |
| `src/sync/triggers.ts` | Starts a sync on open, on return to the app and when the network returns. The only file that uses `expo-network` |
| `src/storage/store.ts` | Gains the time an entry was last sent, and moving stuck entries |

The entries table gets one new column. A phone that already has the step 5 database, such as Rob's test phone, is upgraded in place and keeps its entries.

## Functions
| Function | Does |
| --- | --- |
| `sheetRows(entry)` | The Inspections row and the Items rows, by column name |
| `lineUp(headers, row)` | Values in the Sheet's own column order, or which headers are missing |
| `client.read(sheet)` | Both tabs' headers and the entry IDs already there |
| `client.append(sheet, inspections, items)` | Adds the rows to both tabs in one request |
| `syncer.sync()` | Sends what's waiting. A call during a sync doesn't start a second one, but anything saved meanwhile is still sent |
| `syncer.status()` | For step 7: how many are waiting, and any Sheet that needs attention and why |
| `store.markSent(entryId, time)` | Just before sending |
| `store.moveWaiting(from, to)` | Gives a stuck Sheet's waiting entries to another Sheet (question 1) |

## Tests to write first
Rows
1. A Pre entry gives the exact Inspections row in SPEC.md 10.5, with counts that leave out Payload. (D23)
2. A Post entry has takeoff, landing, planned and actual minutes, and no Payload values. (AC-6.6, 8.3)
3. An unfinished soak leaves `soak_end_at` and `calibrated_at` empty. (AC-6.5)
4. Items has one row per checklist row, with Payload under its own group on Pre entries only.
5. An entry saved before a relabel keeps its old label, and the item ID is the same before and after. (AC-10.5)
6. Times carry the right offset in winter and in summer.
7. Added or moved columns still get the right values; a missing header is named.

Sync, with the stand-in and a fake clock
8. A, B, C arrive in order and are marked synced. (AC-10.4)
9. Saved offline, then the network returns: it syncs with no tap. (AC-10.2)
10. Google writes the rows but the reply is lost: after the retry there is one Inspections row and one set of Items rows. (AC-10.3)
11. After a lost reply nothing is sent for 3 minutes, even if the app is closed and reopened or the network returns.
12. A failure before writing is retried at 10, 20, 40 seconds and so on, up to 5 minutes; a success resets the wait.
13. If B fails, C isn't sent ahead of it.
14. Two accounts: entries saved under A still go to A's Sheet after switching to B. (AC-11.1)
15. With A's sign-in refused, B's entries still sync and A's stay waiting. (AC-11.2)
16. A missing tab or header sends nothing to that Sheet and reports it; other Sheets carry on.
17. Two syncs started at once send each entry once, and an entry saved during a sync is sent too.
18. Entries with no Sheet stay waiting and don't hold up others.

Storage
19. Moving stuck entries changes only the waiting ones from that Sheet; synced entries stay as they were.
20. A step 5 database opens with its entries and state intact.

## Done when
The tests above pass, breaking the code on purpose is caught by a test, the full suite, `npx tsc --noEmit`, `npx eslint .` and a trial bundle for both phones are clean, and the output has been shown to Rob.

## Not in this step
- **Step 7:** the waiting count, gold marks, messages, and the button for stuck entries.
- **Step 8:** the real Google connection, signing in, and creating or finding a Sheet. Also check there by hand what happens to a Sheet in Drive's trash: Google might still accept rows, and they would be lost when the trash empties.
