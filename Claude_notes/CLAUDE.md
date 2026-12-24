# Calypso flight checklist app

iPhone and Android checklist app for daily UAV flights (Calypso Monterey Bay). Full spec: @SPEC.md. Test harness: @TESTING.md. Terms: @../GLOSSARY.md. Current plan: PLAN.md.

## Status
- Stack (decided Dec 20): Expo (React Native) + TypeScript, one codebase for iPhone and Android.
- Decisions and open items are in SPEC.md section 13. If something new comes up, don't invent an answer; ask Rob, then record it in SPEC.md.
- Built: step 1 (catalog, vehicles config, vehicle filter), step 2 (checking, Reset, Save rules, warnings, Flying again), step 3 (soak and flight timers, soak notification, times in entries), step 4 (flight IDs, build profiles, New flight, switching aircraft), step 5 (local storage and the outbox) and step 6 (Sheet rows and sync, against a fake Google client). Step 7 (the screens) is built, both parts; see PLAN.md. Rob checked part 1 on his iPhone on Dec 22; on part 2 he found the keyboard still covering low notes, which is fixed but needs his check. The keyboard fix worked in the iPhone simulator on Dec 23. Step 8 (drawings, Google sign-in, real Log Sheet) is written and tested against stand-ins, but has never talked to Google with a real account: that waits for Rob's iOS client ID in `config/google.json`, then the checks by hand in PLAN.md. All steps are in SPEC.md section 14.

## Commands
- Install: npm install
- All unit and component tests: npm test
- One test file: npx jest path/to/file.test.ts
- Typecheck: npx tsc --noEmit
- Lint: npx eslint .
- Run in the iPhone simulator: npx expo run:ios. On a phone: npx expo run:ios --device. This is the development build that Google sign-in needs. Without a client ID, Expo Go can still open the app: npx expo start --go.
- After changing `config/google.json` or `app.json`: npx expo prebuild --clean -p ios, then build again. `ios/` is generated and not in git.
- E2E: maestro test e2e/ (Android emulator on any OS; iOS simulator needs a Mac)

## How to work here
- Rob handles all git and GitHub work. Read-only git commands (`git status`, `git diff`, `git log`) are fine. Don't run any `git` or `gh` command that changes something, and don't offer to commit, branch or open a PR. Say what files changed and leave the rest to Rob. This overrides any general instruction about branches or commits.
- The first version of the app is built directly on `main`. Branches start once that version exists.
- Plan first: read SPEC.md, write or update PLAN.md, and wait for Rob's OK before building a new feature.
- Build one acceptance-criteria block at a time, tests first. A feature is done when its acceptance criteria tests pass, typecheck is clean, and you've shown the command output.
- Keep checklist rules in `src/core/` as pure functions with no UI, storage or network. UI and sync call into core; core never imports them.
- Inject the clock, ID generator, storage and Sheets client. Never call Date.now() or the Google API directly from core.

## Gotchas
- Put a tab's content in `src/ui/parts/Page.tsx` and text boxes in `Field.tsx`, or the keyboard covers what is being typed.
- On the iPhone, don't shorten the page for the keyboard (`KeyboardAvoidingView` with `padding`). React Native then stops the scroll at the page's old end, and low fields stay covered. `automaticallyAdjustKeyboardInsets` in `Page.tsx` does it properly. Tests can't show this; check it on a phone or simulator.
- Every change on screen goes through `src/ui/session.ts`, which stores it before showing it. Don't keep checklist state in components.
- Timers must be computed from stored start timestamps, not from a ticking counter. iOS suspends backgrounded apps, so a counter would stop.
- The Google Sheets append call has no idempotency key. Duplicate protection comes from the entry_id column (SPEC.md 10.4). Don't remove that check, or the 3-minute wait after a lost reply in `src/sync/syncer.ts`: Google can still write the first request that late.
- Which gear each aircraft carries lives in `config/vehicles.json`. Change gear there, never by hard-coding vehicle checks in components.
- Item IDs (like `pre.power.packs_charged`) are permanent once logged. Change labels freely; never reuse or rename an ID.
- `config/google.json` holds the iPhone client ID, which isn't a secret. While it is null, the sign-in library is never loaded, so the app still runs in Expo Go. Keep the `require` in `src/sync/googleAccount.ts` for that reason.
- The sign-in library's error numbers overlap (-5 is both "cancelled" and "no network"). Go by the error's domain, as `googleAccount.ts` does.
- Never read or commit Google OAuth client secrets or tokens. They live outside the repo.
- If the stored shape of `AppState` changes, raise `STATE_VERSION` in `src/storage/store.ts` and teach it to read the old shape, or phones lose their stored checklist on update.
- Payload is cleared only by Payload Reset. New flight, a vehicle switch and a new day must leave it alone (SPEC.md section 6).
- The app only uses Sheets it created (`drive.file`). Don't add a file picker or a wider scope.
- Style is three tones only: navy, cream, gold. No other colours, including for errors or disabled states (use opacity and gold outlines). The one exception is the brief red flash on the first missing row after a refused Save (D29).
