# Calypso flight checklist app

iPhone and Android checklist app for daily UAV flights (Calypso Monterey Bay). Full spec: @SPEC.md. Test harness: @TESTING.md.

## Status
- Stack (decided Dec 20): Expo (React Native) + TypeScript, one codebase for iPhone and Android.
- Decisions and the three remaining wording notes are in SPEC.md section 13. If something new comes up, don't invent an answer; ask Rob, then record it in SPEC.md.

## Commands
- Install: npm install
- All unit and component tests: npm test
- One test file: npx jest path/to/file.test.ts
- Typecheck: npx tsc --noEmit
- Lint: npx eslint .
- Run on a phone: npx expo start (then open in Expo Go or a dev build)
- E2E: maestro test e2e/ (Android emulator on any OS; iOS simulator needs a Mac)

## How to work here
- Plan first: read SPEC.md, write or update PLAN.md, and wait for Rob's OK before building a new feature.
- Build one acceptance-criteria block at a time, tests first. A feature is done when its acceptance criteria tests pass, typecheck is clean, and you've shown the command output.
- Keep checklist rules in `src/core/` as pure functions with no UI, storage or network. UI and sync call into core; core never imports them.
- Inject the clock, ID generator, storage and Sheets client. Never call Date.now() or the Google API directly from core.

## Gotchas
- Timers must be computed from stored start timestamps, not from a ticking counter. iOS suspends backgrounded apps, so a counter would stop.
- The Google Sheets append call has no idempotency key. Duplicate protection comes from the entry_id column (SPEC.md 10.4). Don't remove that check.
- Which gear each aircraft carries lives in `config/vehicles.json`. Change gear there, never by hard-coding vehicle checks in components.
- Item IDs (like `pre.power.packs_charged`) are permanent once logged. Change labels freely; never reuse or rename an ID.
- Never read or commit Google OAuth client secrets or tokens. They live outside the repo.
- Style is three tones only: navy, cream, gold. No other colours, including for errors or disabled states (use opacity and gold outlines).
