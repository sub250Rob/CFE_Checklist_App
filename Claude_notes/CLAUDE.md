# Calypso flight checklist app

iPhone and Android checklist app for daily UAV flights (Calypso Monterey Bay). Full spec: @SPEC.md. Test harness: @TESTING.md. Terms: @../GLOSSARY.md. Current plan: PLAN.md.

## Status
- Stack (decided Dec 20): Expo (React Native) + TypeScript, one codebase for iPhone and Android.
- Decisions and open items are in SPEC.md section 13; none blocks step 7. If something new comes up, don't invent an answer; ask Rob, then record it in SPEC.md.
- Built: step 1 (catalog, vehicles config, vehicle filter), step 2 (checking, Reset, Save rules, warnings, Flying again), step 3 (soak and flight timers, soak notification, times in entries), step 4 (flight IDs, build profiles, New flight, switching aircraft), step 5 (local storage and the outbox) and step 6 (Sheet rows and sync, against a fake Google client). Step 7 (the screens) is built, both parts; see PLAN.md. Rob checked part 1 on his iPhone on Dec 22; part 2 still needs his check. Sync runs in the app, but with `src/sync/notConnected.ts` in place of Google and no Log Sheet connected. Next: a plan for step 8, the drawings, Google sign-in and the real Sheet; O10 needs Rob's answer then. All steps are in SPEC.md section 14.

## Commands
- Install: npm install
- All unit and component tests: npm test
- One test file: npx jest path/to/file.test.ts
- Typecheck: npx tsc --noEmit
- Lint: npx eslint .
- Run on a phone: npx expo start. Expo Go is enough for screens and timers; Google sign-in needs a development build.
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
- Every change on screen goes through `src/ui/session.ts`, which stores it before showing it. Don't keep checklist state in components.
- Timers must be computed from stored start timestamps, not from a ticking counter. iOS suspends backgrounded apps, so a counter would stop.
- The Google Sheets append call has no idempotency key. Duplicate protection comes from the entry_id column (SPEC.md 10.4). Don't remove that check, or the 3-minute wait after a lost reply in `src/sync/syncer.ts`: Google can still write the first request that late.
- Which gear each aircraft carries lives in `config/vehicles.json`. Change gear there, never by hard-coding vehicle checks in components.
- Item IDs (like `pre.power.packs_charged`) are permanent once logged. Change labels freely; never reuse or rename an ID.
- Never read or commit Google OAuth client secrets or tokens. They live outside the repo.
- If the stored shape of `AppState` changes, raise `STATE_VERSION` in `src/storage/store.ts` and teach it to read the old shape, or phones lose their stored checklist on update.
- Payload is cleared only by Payload Reset. New flight, a vehicle switch and a new day must leave it alone (SPEC.md section 6).
- The app only uses Sheets it created (`drive.file`). Don't add a file picker or a wider scope.
- Style is three tones only: navy, cream, gold. No other colours, including for errors or disabled states (use opacity and gold outlines). The one exception is the brief red flash on the first missing row after a refused Save (D29).
