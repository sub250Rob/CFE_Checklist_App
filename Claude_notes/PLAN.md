# PLAN: build step 5, saving on the phone and the outbox

Status: approved by Rob and built Dec 22, 2026; the iPhone check is still to do. Approved with the suggested answer to both questions (the first is now D21 in SPEC.md).
Spec: SPEC.md sections 10, 11, 12 and 14 (step 5). Steps 1 to 4 are built.

## What this step delivers
- Everything the app remembers is stored on the phone, so closing the app, a dead battery or a restart loses nothing: the checklist, timers, chosen aircraft, flight numbers and build profiles.
- The outbox: every saved entry is stored in order, along with which Sheet it belongs to and whether it has been synced. Step 6 sends them.

## Questions for Rob (both answered: as suggested)
1. **Entries saved before a Google Sheet is connected (O11).** The spec says each entry keeps the account and Sheet it was saved under, but on a new phone you may fly before signing in.
   - Suggested: Save works anyway. Those entries wait, and go to the first Sheet you connect.
   - Alternative: ask which Sheet they belong to when you connect one. Safer if the first account you sign in with might not be the right one for those flights, but it's an extra screen.
2. **A first try on your iPhone.** So far nothing has run on a phone. The tests here use a real database on the Mac, but not the phone's own.
   - Suggested: at the end of this step, replace Expo's placeholder page with a small check page, to be removed in step 7. You open it in the Expo Go app, tap a few times, close it fully and reopen it to see that everything is still there. It takes a few minutes, and would find a phone problem now rather than under all of step 7. If the App Store version of Expo Go doesn't support this Expo release yet, we skip it.
   - Alternative: wait for the real screens in step 7.

The rest of this plan uses the suggested answers.

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-5.2 A build profile shows the same rows after a restart | Full; finishes the half left from step 1 |
| AC-5.3 Flight numbers carry on after a restart | Full |
| AC-6.3, 8.1 Timers are right after a relaunch | Full; finishes the half left from step 3 |
| AC-10.2 Saving in airplane mode stores the entry | Storing it; syncing when the network returns is step 6 |
| AC-10.4 Entries saved in order A, B, C stay in that order | The order in the outbox; the order in the Sheet is step 6 |
| AC-11.1 Queued entries keep the Sheet they were saved under | The stored half; sending them is step 6 |
| Section 12: all state survives closing and relaunching | Full |

## Rules this plan fixes
The spec leaves these details open. Approving the plan approves them.
- **Every change is stored as it happens**, not on a timer or when the app closes. Phones close apps without warning.
- **A Save is all or nothing.** The entry, the used flight number and the "saved" mark on the tab are stored in one go. If the app dies halfway, either all of it happened or none of it did.
- **If the phone can't store something**, for example because it is full, the app says so. A Save that failed is never shown as saved, and you can try again.
- **Entries stay on the phone after syncing**, with their gold mark. They are small, and they act as a backup if a Sheet is deleted. v1 has no delete.
- **If the stored checklist can't be read**, the app starts with a blank one and tells you, and keeps the unreadable copy rather than wiping it. Entries are stored separately and aren't affected.
- **Gear comes from the current app version.** After an update that changes an aircraft's gear, a flight in progress shows the new rows.

## New library
`expo-sqlite`, Expo's own package for SQLite, the database built into both kinds of phone. It works in Expo Go. I chose it over simple key-value storage because a Save has to store several things in one go.

## Files
| File | Holds |
| --- | --- |
| `src/storage/store.ts` | All storing and loading: the app's state, the entries and the outbox |
| `src/storage/db.ts` | The few database operations the store needs, so tests can swap the database |
| `src/storage/expoDb.ts` | The only file that uses `expo-sqlite` |
| `src/storage/__tests__/store.test.ts` | Tests against a real SQLite database, using the one built into Node |
| `App.tsx` | The temporary check page (question 2) |

The database has two tables: one holding the app's state, and one with a row per entry, in the order saved. It carries a version number so later app versions can upgrade it.

## Functions
| Function | Does |
| --- | --- |
| `openStore(db, vehicles)` | Creates the tables on first use |
| `load()` | The stored state, a new one on first launch, or a new one marked "unreadable" |
| `saveState(state)` | After every change |
| `saveEntry(state, entry, sheet)` | After a Save: the entry and the state together. `sheet` is empty if none is connected |
| `entries()`, `waiting()` | All entries, and the ones not yet synced, oldest first |
| `markSynced(entryId, time)` | Used by step 6 |
| `connectSheet(sheet)` | Gives waiting entries that have no Sheet this one (question 1) |

## Tests to write first
"Reopened" means a new store on the same database file, as after closing the app.
1. First launch gives a blank state with no aircraft and nothing waiting.
2. A half-finished flight comes back exactly as it was when reopened: checks, notes, planned time, aircraft, flight ID and Payload.
3. A soak and a flight timer started before closing show the right time when reopened 20 minutes later. (AC-6.3, 8.1)
4. A custom profile shows the same rows when reopened, and the next flight number carries on. (AC-5.2, 5.3)
5. Entries A, B, C come back in that order when reopened, even if the phone's clock moved backwards between them. (AC-10.4)
6. An entry comes back exactly as saved, and later changes to the checklist or a profile name don't alter it.
7. If storing the entry fails, the state isn't stored either, and the reverse. The error reaches the caller.
8. The same entry can't be stored twice.
9. Marking B synced leaves A and C waiting, in order, and B still in the full list. This holds when reopened.
10. Entries keep the Sheet they were saved under when a second Sheet is connected. (AC-11.1)
11. Entries with no Sheet get the first one connected, and only those. (O11)
12. Unreadable state gives a blank one marked "unreadable", keeps the bad copy, and leaves the entries alone. The same goes for state written by a newer app version.
13. A gear change in the config shows up in a stored flight when reopened.

## Done when
The tests above pass, breaking the code on purpose is caught by a test, the full suite, `npx tsc --noEmit`, `npx eslint .` and a trial bundle for both phones are clean, and the output has been shown to Rob. If you agree to question 2, the check page has also been tried on your iPhone.

## Not in this step
Sending anything to Google, retries, and noticing when the network returns (step 6). The real screens, the waiting count, gold marks and error messages (step 7). Signing in and choosing a Sheet (step 8).
