# PLAN: build step 8, the drawings, Google sign-in and the real Log Sheet

Status: approved by Rob on Dec 23. The code for both parts is written and its tests pass. Still to do: the Google Cloud setup (Rob), then the checks by hand, which are the first time the app talks to Google.
Spec: SPEC.md sections 3, 5, 10, 11 and 14 (step 8). Steps 1 to 7 are built.

## What this step delivers
- **Part 1, the drawings:** aircraft icons, the faint grid and the dashed flight path. Runs in Expo Go, and needs nothing from Google.
- **Part 2, Google:** sign in, make or reconnect a Log Sheet, and really send the waiting entries. Needs the Google Cloud project below and a development build: our own copy of the app, put on the iPhone from the Mac by cable. From then on that build replaces Expo Go.

Carried over from step 7: the keyboard fix. It worked in the iPhone simulator on Dec 23; a quick look on Rob's phone will settle it.

Already answered (Rob, Dec 22): on connecting a Log Sheet, the app reads the flight IDs in it, so numbers carry on after a reinstall (D30).

## Answers from Rob (Dec 23)
1. The app's permanent ID is `com.calypsomontereybay.checklist` (D31).
2. One Google account is signed in at a time (D32).
3. The planes are drawn from Rob's photos (D33).

## The drawings
All of them are thin gold lines on navy with no fill, seen from above, and hidden from screen readers.
- **Aircraft icons**, on the four Setup buttons and beside the flight ID at the top of Setup. On the chosen button, which is filled gold, the lines are navy.
  - M300: slim body, four arms in an X, a circle for each propeller, two batteries at the back, a camera at the front.
  - Striver Mini and E400: long straight wing, slim body and tail, with lift propellers on two booms. The E400's wing is drawn longer, and its booms carry the tail.
  - Custom: a plain X frame with a square centre plate and four propellers.
- **Grid:** thin cream lines at about 6% strength, 24 points apart, behind every tab. It stays still while the page scrolls.
- **Flight path:** a dashed gold line on Fly, above the timer. It leaves a launch pad, flies survey passes back and forth, and returns to the pad.

## Google Cloud setup (Rob)
Menu names can differ a little. If Google asks for something not listed, stop and ask.
1. Go to console.cloud.google.com with a Google account you will keep for years. Your own or a Calypso account is safer than UCSC, which may not allow projects and which you could lose.
2. Make a project named `Calypso Checklist`.
3. APIs & Services, Library: enable **Google Sheets API** and **Google Drive API**.
4. Google Auth Platform, Get started: app name `Calypso Checklist`, your email for support and contact, audience **External**. Don't upload a logo, because that starts a Google review.
5. Data Access: add only the scope `https://www.googleapis.com/auth/drive.file`. Then Audience: **Publish app**, so the status is "In production". In Testing, sign-ins expire after 7 days.
6. Clients, Create client: type **iOS**, name `iPhone`, bundle ID `com.calypsomontereybay.checklist`. Leave the App Store ID and Team ID empty.
7. Send Claude the iOS **client ID** (it ends in `.apps.googleusercontent.com`). It isn't a secret. Never send or save a client *secret* here; the iPhone client doesn't have one.

The Android client needs the fingerprint of the key that signs the APK, so it's made in step 10.

## On the Mac (part 2)
- Rob: Xcode, Settings, Accounts: sign in with the Apple ID. A free account is enough to test, but the app then stops opening after 7 days. The paid membership removes that.
- Claude: install CocoaPods with Homebrew (needed to build for iPhone), and Apple's iPhone simulator through Xcode, a download of several GB. With the simulator Claude can check the keyboard, scrolling and layout before asking Rob to.

## New libraries
| Library | Why | From |
| --- | --- | --- |
| `react-native-svg` | The drawings | Software Mansion; the version Expo recommends |
| `@react-native-google-signin/google-signin` | Google's own sign-in screen; keeps the sign-in in the phone's secure storage | The widely used one that Expo's guide lists. Free version |
| `expo-dev-client` | The development build | Expo |

Sheets and Drive are called with plain web requests, so no Google library is needed for them.

## Rules this plan fixes
1. **Connecting.** After sign-in the app lists the Log Sheets it made in that account, newest first, and offers "Make a new Log Sheet". It never picks one by itself.
2. **A new Log Sheet** is named `Calypso flight log` and has the Inspections and Items tabs with their headers. The pilot can rename it. If the reply to making one is lost, the app lists the Sheets again instead of making a second.
3. **Flight numbers (D30).** Connecting reads the flight_id column and raises the phone's last number for each aircraft and day to the highest found, never lowers it. If that read fails, the Sheet isn't connected and the app says so. An ID already used on this phone is never changed, so connect before the first flight after a reinstall. Flights that never reached the Sheet can't be known.
4. **Remembered.** The account and Log Sheet are stored on the phone and survive a restart. Setup shows both. No signal never signs anyone out.
5. **Signing out or switching** leaves every entry where it is. Entries for an account that isn't signed in are shown as stuck, with its name.
6. **A Log Sheet in Drive's trash counts as deleted.** Google may still accept rows there, and they would vanish when the trash empties.
7. **What Google's answers mean.** Busy (429): try later. Refused sign-in (401): get a fresh pass once, then ask the pilot to sign in. Not allowed or not found (403, 404): stuck, except when Google says it's a rate limit. A server error or 30 seconds of silence while adding rows counts as a lost reply, so the 3-minute wait applies.
8. **Notes are always text.** A note starting with `=` never becomes a formula.
9. **A cancelled sign-in** changes nothing and shows no error. Google treats some blocked sign-ins, and a signal lost at the last moment, as cancelled, so those are silent too. A sign-in blocked by UCSC says the organisation doesn't allow the app, and to use another account.
10. **One sign-in at a time.** Nothing syncs while Google's sign-in screen is open, because the library would lose track of the sign-in.

## Files
| File | What it does |
| --- | --- |
| `src/ui/drawings/` | `AircraftIcon.tsx`, `Grid.tsx`, `FlightPath.tsx` |
| `src/core/flightId.ts` | Raise the last numbers from a list of flight IDs |
| `src/sync/googleSheets.ts` | The real `SheetsClient`, plus list and make Log Sheets. Takes `fetch` and a way to get a pass, so tests can stand in for both |
| `src/sync/googleAccount.ts` | Sign in, sign out, get a pass. The only file that uses the sign-in library |
| `src/storage/store.ts` | Remember the connected Log Sheet, apart from `AppState` |
| `src/ui/session.ts`, `src/ui/tabs/LogSheet.tsx` | Connect, switch and show the account and Log Sheet |
| `config/google.json` | The iPhone client ID |
| `src/ui/connecting.ts` | Signing in, choosing and making a Log Sheet; part of the session |
| `app.json`, `app.config.js`, `App.tsx` | App ID; sign-in setup, made from the client ID; the real client in place of `notConnected.ts`, which is gone |

## Tests, written first
1. Flight numbers: a Sheet with E400-261222-02 makes the next one 03; a higher number on the phone stays; other aircraft and days are separate; cells that aren't flight IDs are ignored (AC-11.6).
2. The Google client with a stand-in for `fetch`: the exact requests; columns found by header; both tabs added in one request; `=` stays text; each answer in rule 7; trash; the 30-second limit.
3. Connecting: list, make, reconnect without touching old rows (AC-11.3), a failed read, a lost reply while making one, and still connected after a restart.
4. Accounts: the switch warning, entries of the first account going when it returns (AC-11.1), cancelled and blocked sign-ins (AC-11.2).
5. Drawings: each aircraft shows its own icon, and none is read out.
Then the mutation check, the full suite, typecheck and lint. No automated test calls Google.

## By hand, with a throwaway Log Sheet
On Rob's iPhone: a UCSC and a personal account; make a Log Sheet and see entries A, B, C arrive in order; save in airplane mode, then reconnect; delete the app, reinstall, reconnect, and see the next flight number carry on; trash the Log Sheet and see the entries reported as stuck; still signed in after 8 days.

Also by hand, because Google's documentation doesn't say: a note starting with `=` arrives as text; signing in without ticking the Drive box gives the app's own message; what a sign-in blocked by UCSC looks like.

## Once the client ID is here
1. Put it in `config/google.json`.
2. `npx expo prebuild --clean -p ios`, then `npx expo run:ios --device` with the iPhone on its cable.

## Not in this step
- Android: its sign-in library reuses the last account without asking, so switching needs a sign-out first (step 10).
- The Android build and its Google client, and finding an iPhone-made Log Sheet from Android (step 10).
- App icon and opening screen (step 10).
