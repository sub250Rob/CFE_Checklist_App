# SPEC: Calypso flight checklist app (v1)

Source: review doc "Calypso daily checklists DRAFT" v1.4, Dec 20, 2026. Updated Dec 22, 2026 after a design review with Rob. Owner: Rob. Terms are defined in `../GLOSSARY.md`. Section 13 lists the decisions and what is still open.

## 1. Goal
A phone checklist that walks one pilot through vehicle-operation checks for a flight day, records each pre- and post-flight inspection, and adds it to a living log in Google Sheets, working offline at beach and boat launch sites.

Out of scope for v1: weather, airspace, wildlife, permits and papers, crew, incident reporting (covered by separate waivers and docs); flight controller logs (stay in the GCS); multi-user (colleagues can install the app, but each install serves one pilot with their own Log Sheet); adding aircraft inside the app.

Platforms (decided Dec 20): Expo (React Native) + TypeScript, one codebase for iPhone and Android.
- iPhone: Rob's field phone. Rob will pay for the Apple Developer Program (Dec 22), because apps signed with a free account stop opening after 7 days. The membership must be in place before field use.
- Android: an APK for colleagues and partners, installed directly, no store account needed.

## 2. Users and context
- Each install: one pilot, one phone, one Log Sheet at a time, often no signal (Terrace Point, Moss Landing, RV Paragon).
- Gloves and sun: big tap targets, high contrast within the three tones.
- Aircraft: DJI M300 (sensor tests), Striver Mini, Event38 E400 (VTOL surveys), Custom multirotor (Rob's builds).

## 3. Look
- Three tones only: navy background, cream text, gold accents. Matches Rob's business card.
- Mono type, faint grid, gold corner brackets, dashed gold flight path, line-art drone icons.
- One exception (Rob, Dec 22): a brief red flash around the first missing row when a Save is refused. Red is used nowhere else.
- Checked rows fill gold. Disabled controls use reduced opacity, not a fourth colour.

## 4. Navigation
- Tab bar, in order: Setup, Payload, Pre-flight, Fly, Post-flight.
- Each tab is a list of tappable checkbox rows grouped under headers, with a done count badge (for example 12/16).
- Every tab except Setup has Reset, which clears that tab's selections. Setup has none (Rob, Dec 22): the vehicle decides the rows on every other tab, so New flight and switching vehicle (section 5) do that job, with a warning.
- Payload Reset also clears the soak countdown, and asks first once the soak has started (Rob, Dec 22). Fly Reset also clears the flight timer. Post-flight Reset also turns off Flying again.
- Pre-flight and Post-flight are log tabs. They have Save. Their Reset is locked until the current entry is saved on the phone.

Acceptance criteria
- AC-4.1 Tapping an unchecked row checks it; tapping a checked row clears it; the badge count updates.
- AC-4.2 Reset on Payload or Fly clears that tab's checks; Payload Reset clears the soak timer; Fly Reset clears the flight timer.
- AC-4.3 On Pre-flight and Post-flight, Reset is disabled while any change is unsaved, and enabled straight after Save, with or without network.
- AC-4.4 Reset on one tab never changes another tab. Setup shows no Reset.

## 5. Setup
- Vehicle selector: M300, Striver Mini, E400, Custom multirotor.
- The vehicle decides which items appear on every tab (section 9 matrix). Items that don't apply are hidden, not shown disabled.
- Custom multirotor: on/off toggles for optional gear only (Rob, Dec 22): RFD, ELRS, ADS-B out, RTK, extra payload control, live camera feed. Every other custom row, including flotation, seals and recovery beacon, always shows, so a profile can't hide a safety check. Toggles are saved as a named build profile (for example "Hex v2") so they're set once (Rob, Dec 20).
- A flight is one takeoff to one landing (Rob, Dec 22). A battery swap starts a new flight with its own ID and entries.
- Each flight gets an ID, shown as soon as the vehicle is chosen or New flight is pressed, and fixed when it is first used. Pattern (Rob signed off, Dec 20): `AIRCRAFT-YYMMDD-NN`.
  - AIRCRAFT: M300, STRV (Striver Mini), E400, or the custom build profile's 4-character code. Codes live in `config/vehicles.json`.
  - YYMMDD: the phone's local date when the ID is first used, by a Save or by Armed (Rob, Dec 22). Until then the ID shown follows today's date.
  - NN: that aircraft's (or profile's) flight number for the day, two digits from 01; each code counts separately. A number is used up only once an entry is saved or Armed is checked under it; until then it is given out again (Rob, Dec 22), so a mis-tap leaves no gap.
  - Examples: M300-261220-01, STRV-261220-01, E400-261220-02 (second E400 flight that day), HEXV-261220-01 (profile "Hex v2").
  - Profile code: when a build profile is made, the app prefills 4 uppercase letters or digits from its name (first four, spaces and punctuation dropped), the user can edit it, and the app refuses a code already used by another profile or a vehicle, so "Hex v2" and "Hex v3" can't collide.
- New flight button (Rob, Dec 22): keeps the vehicle, issues the next flight ID, and clears Pre-flight, Fly and Post-flight together. Payload is left alone.
- Switching vehicle: one flight at a time. It clears Pre-flight, Fly and Post-flight and issues an ID for the new vehicle. Payload is left alone.
- Both ask for confirmation first if anything is unsaved: a change on Pre-flight or Post-flight since its last Save, or a takeoff or landing time that no Post-flight entry carries yet. Choosing the vehicle already chosen does nothing.
- Build profiles can be changed later (Rob, Dec 22): name and gear at any time, the code only until it is first used in a flight ID. No deleting in v1. Names must differ, ignoring capitals.

Acceptance criteria
- AC-5.1 Each vehicle shows exactly the items the matrix gives it.
- AC-5.2 A custom build profile shows the always-on custom rows plus the optional gear toggled on, and the same profile shows the same items after an app restart.
- AC-5.3 The first flight of the day for an aircraft gets NN=01, the next 02; a new day starts again at 01.
- AC-5.4 Pre- and post-flight entries for one flight carry the same flight ID.
- AC-5.5 Every flight ID matches `^[A-Z0-9]{4}-\d{6}-\d{2}$`.
- AC-5.6 Two aircraft flying the same day each start at 01.
- AC-5.7 Creating a profile whose code is already in use (by a profile or by M300, STRV or E400) is refused with a message; editing the code to a free one is accepted.
- AC-5.8 New flight keeps the vehicle, gives the next ID, clears Pre-flight, Fly and Post-flight, and leaves Payload unchanged.
- AC-5.9 With anything unsaved, New flight and switching vehicle ask first; cancelling changes nothing, confirming clears.
- AC-5.10 Choosing E400, switching to M300 without saving or arming, then choosing E400 again gives the same E400 number. After a Save or Armed, the next ID is one higher.
- AC-5.11 A custom profile offers toggles for the six optional gear items and nothing else.
- AC-5.12 An unused ID follows today's date and is fixed by the first successful Save or by Armed. A refused Save doesn't use it up, and once fixed it stays the same past midnight.
- AC-5.13 A profile's name and gear can be changed at any time and its code until the code is in a flight ID; after that a code change is refused with a message. Entries already saved keep the old name.

## 6. Payload (after Setup, so the soak runs during pre-flight)
- Lens clean
- SD card installed
- Ambient temperature soak, at least 10 minutes: a 10:00 countdown that keeps running across tabs and while the app is in the background, shown on the Payload badge
- Calibrated against the black box: locked until the soak countdown reaches zero, because calibrating before the sensor reaches ambient temperature gives a bad reference
- Payload is logged with the Pre-flight entry (Rob, Dec 20): lens clean, SD card installed, soak start and end times, and black-box calibration time. Payload has Reset but no Save of its own; the Pre-flight Save carries it. This gives each calibration a dated record tied to its flight ID.
- Carry-over (Rob, Dec 22): one soak and calibration can cover many flights. Payload is cleared only by Payload Reset, never by New flight, a vehicle switch or a new day. Each Pre-flight entry repeats the original times, so an old calibration is visible by its date.
- Unfinished Payload (Rob, Dec 22): Pre-flight shows a warning while any Payload row is unchecked, and Save still works. Payload rows need no note.

Acceptance criteria
- AC-6.1 Starting the soak stores a start timestamp; remaining time = 10:00 minus (now minus start), never below zero.
- AC-6.2 The calibration row can't be checked before remaining time is zero, and can be checked at zero.
- AC-6.3 The countdown stays correct after switching tabs, backgrounding and relaunching the app.
- AC-6.4 A local notification fires when the soak ends (if notifications are allowed).
- AC-6.5 The Pre-flight entry carries lens_clean, sd_installed, soak_start_at, soak_end_at and calibrated_at; a soak that hasn't finished leaves soak_end_at and calibrated_at empty.
- AC-6.6 Post-flight entries carry no Payload fields.
- AC-6.7 After New flight, a vehicle switch or a date change, Payload checks and times are unchanged, and the next Pre-flight entry carries the same soak and calibration times.
- AC-6.8 With a Payload row unchecked, Pre-flight shows a warning and Save is still accepted; the warning goes away when all Payload rows are checked.
- AC-6.9 Calibrating after Pre-flight is saved shows a reminder and lets Pre-flight be saved again; the new entry carries the calibration and the reminder goes. Pre-flight Reset stays enabled throughout.
- AC-6.10 Tapping the soak row starts the soak; the row checks itself at zero, and tapping it during or after the soak changes nothing. A new calibration after a Payload Reset counts as not yet logged.

## 7. Pre-flight (Striver Mini on PX4, and custom ArduPilot / PX4 builds)
Airframe: props (no damage, installed properly); motors (no damage); airframe (no damage); control surfaces (no damage, articulate properly; fixed-wing only).
Power: packs installed properly; packs fully charged; no swelling or smell; ESC tone sounds normal.
Recovery: all waterproof seals checked; flotation installed and intact.
Systems, Links: Remote ID on and broadcasting; drone ADS-B on and broadcasting (if fitted); recovery beacon on and broadcasting; RFD command and control link connected to GCS; ELRS connected to radio; extra payload control connected (if fitted); live camera feed streaming (if fitted).
Systems, Navigation: GPS at 25 or more satellites with home point set; RTK on and connected (if fitted); barometer OK; GPS-loss action checked in the GCS (Rob, Dec 22; also on the E400, not the M300).
Systems, Health: gyro, accelerometer and compass each "no calibration warnings in the GCS"; firmware up to date. (Compass and magnetometer are one sensor in ArduPilot and PX4; PX4 reports gyro and accel separately, so there are three boxes and no IMU box.)
Plan: correct plan loaded and visible in the GCS; launch / landing pad deployed; planned mission time typed in, in minutes.

## 7b. Pre-flight differences for the DJI M300
Drafted Dec 20 from DJI's documentation after Rob asked for explicit DJI versions; adjust `config/vehicles.json` or the catalog if his aircraft differs.
Links: controller linked (DJI RC Plus with DJI Pilot 2, or Smart Controller Enterprise with DJI Pilot); Remote ID broadcasting (built into firmware); AirSense on and receiving (receive-only ADS-B); live camera feed streaming.
Recovery: none. The M300 carries no flotation, seals or recovery beacon (Rob, Dec 22), so those rows don't show.
Navigation: adds RTK connected (D-RTK 2 or network RTK). Always shown; on a flight without RTK, leave it unchecked with a note (Rob, Dec 22). No GPS-loss row.
Health: pilot app pre-flight check shows IMU, compass and GNSS normal; vision sensors clean; aircraft, controller and battery firmware current.
Power: adds both TB60 packs seated and warmed.

## 7c. Pre-flight differences for the Event 38 E400
The E400 runs its maker's own flight stack, like the DJI M300 (Rob, Dec 20), so it gets vendor-style boxes in place of the ArduPilot / PX4 ones.
Links: E400 command link connected to GCS (replaces RFD and ELRS); Remote ID on and broadcasting; drone ADS-B on and broadcasting; recovery beacon on and broadcasting; extra payload control connected; live camera feed streaming.
Health: GCS pre-flight check shows sensors normal (replaces the Gyro, Accel and Compass boxes); E400 firmware current.
Airframe, Power, Recovery, Navigation and Plan are as in section 7, with control surfaces shown.

## 8. Fly and Post-flight
Fly: Armed box; if Pre-flight hasn't been saved, Fly shows a warning but Armed still works (Rob, Dec 20: warn, don't lock). Checking Armed records the takeoff time and starts a timer (Rob, Dec 22) that counts up against the planned mission time and turns gold if it runs past. Unchecking Armed after an aborted start clears the timer and times, and so does Fly Reset; the app asks first if no Post-flight entry has those times yet. A Landed button records the landing time and stops the timer; tapping it again undoes it. Post-flight warns if either time is missing and still saves.
Post-flight: disarm confirmed; airframe and props inspected; airframe and props cleaned (salt spray wiped with a damp freshwater cloth and dried); packed for transport. No FCU log box.
Flying again switch on Post-flight (Rob, Dec 22): for battery swaps. When on, the cleaned and packed rows are hidden for that flight, so they need no check or note. It is off at the start of every flight.

Acceptance criteria
- AC-8.1 Checking Armed stores the takeoff timestamp; the flight timer is computed from it and survives backgrounding.
- AC-8.2 The timer shows the overrun state once elapsed time passes the planned mission time.
- AC-8.3 Takeoff and landing times appear in the post-flight log entry.
- AC-8.4 With Pre-flight unsaved, the Fly tab shows a warning and Armed can still be checked; after Pre-flight is saved, the warning is gone.
- AC-8.5 Landed stores the landing timestamp and stops the timer; unchecking Armed clears the timer, takeoff and landing times.
- AC-8.6 With Flying again on, the cleaned and packed rows are hidden and Post-flight saves without them; with it off, they follow the normal check-or-note rule.
- AC-8.7 New flight turns Flying again off.
- AC-8.8 With a takeoff or landing time that no Post-flight entry has, unchecking Armed and Fly Reset ask first; once an entry has them, they don't.
- AC-8.9 With takeoff or landing missing, Post-flight warns and Save is accepted. Tapping Landed after that Save shows a reminder and lets Post-flight be saved again; the new entry carries the landing time and the reminder goes.
- AC-8.10 After a Post-flight entry with a landing time, Armed can't be checked again until New flight.

## 9. Item catalog and vehicle matrix
- All items live in one data file (`src/core/catalog`), each with: stable `id`, `tab`, `group`, `label`, `appliesTo` (vehicles), `optional` (shown only if fitted), `lockedUntil` (for example soak done).
- Which gear each vehicle carries lives in one data file, `config/vehicles.json`, not in code, so a gear change is an edit to that file and no code change. The catalog's `appliesTo` and `optional` flags are resolved against it at runtime.
- Values below are Rob's, Dec 20 and 22, "for right now", so expect edits to the config file. The file ships inside the app, so a gear change reaches phones with the next build.

| Gear / item | M300 | Striver Mini | E400 | Custom |
| --- | --- | --- | --- | --- |
| Flight ID code | M300 | STRV | E400 | profile's 4-character code |
| Flight stack | DJI (vendor) | PX4 | Event 38 (vendor) | ArduPilot or PX4, per profile |
| Vendor command link box | yes | no | yes | no |
| Vendor sensor check box | yes | no | yes | no |
| Gyro / Accel / Compass boxes | no | yes | no | yes |
| Control surfaces | no | yes | yes | no |
| RFD link | no | yes | no | toggle |
| ELRS link | no | yes | no | toggle |
| ADS-B out | no | yes | yes | toggle |
| AirSense (receive) | yes | no | no | no |
| RTK | yes (note when not used) | no | no | toggle |
| Extra payload control | no (for now) | no | yes | toggle |
| Live camera feed | yes | no | yes | toggle |
| TB60 packs | yes | no | no | no |
| Vision sensors clean | yes | no | no | no |
| Waterproof seals | no | yes | yes | yes |
| Flotation | no | yes | yes | yes |
| Recovery beacon | no | yes | yes | yes |
| GPS-loss action check | no | yes | yes | yes |

Acceptance criteria
- AC-9.1 Changing a value in `config/vehicles.json` (for example turning off ADS-B out for the E400) changes what the Pre-flight tab shows, with no code change.
- AC-9.2 A malformed or missing vehicles file fails loudly at startup with a clear message, never silently shows an empty or full list.

## 10. Notes, Save and the living log
10.1 Notes: Pre-flight and Post-flight each have a general notes field and a per-item note.
10.2 Save: allowed when every visible item is checked, or every unchecked item has a note. Payload rows are exempt (section 6). Save stores the entry on the phone at once. Changing something and saving again makes a new entry with its own entry_id and the same flight ID; the latest saved_at is the current one, and earlier rows stay as history (Rob, Dec 22). Save does nothing if nothing has changed since the last Save.
10.3 Sync: when online and open (Rob, Dec 22), the app appends saved entries to a Google Sheet. Synced entries get a gold mark; the tab shows a count still waiting. Failed syncs retry with backoff (10 seconds, doubling to 5 minutes) and never block the checklist. After a lost reply, that Sheet waits 3 minutes, because Google may still write the rows. A refused sign-in, or a missing tab or header, is reported and not retried on a timer.
10.4 No duplicates: each entry has a UUID `entry_id`. Before appending, the app reads the Sheet's entry_id column and skips IDs already present. This matters because the append call can succeed on Google's side while the phone loses the reply, and a blind retry would add the row twice.
10.5 Sheet layout. Columns are found by header name, so the pilot can add or move columns. The headers are the names below, with `unchecked_items` and `general_notes` for the two written out in words. Times are text like `2026-12-22T14:05:09TZ-8:00` (D26), `actual_min` has one decimal, lens_clean and sd_installed are yes or no.
- Inspections tab, one row per Save: entry_id, flight_id, saved_at (local time with offset), aircraft, build_profile, phase (pre or post), checked, total (both without the Payload rows; Rob, Dec 22), unchecked items with notes, general notes, lens_clean, sd_installed, soak_start_at, soak_end_at, calibrated_at (Pre rows only), planned_min, actual_min, takeoff_at, landing_at.
- Items tab, one row per visible item: entry_id, flight_id, item_id, group, label, status (checked or unchecked), note. Payload checks appear here under group Payload, for Pre rows only.

Acceptance criteria
- AC-10.1 Save is refused with an unchecked item that has no note, and accepted once a note is added.
- AC-10.2 Saving in airplane mode stores the entry; turning network on syncs it without user action.
- AC-10.3 A sync that fails after Google wrote the row, then retries, leaves exactly one Inspections row and one set of Items rows.
- AC-10.4 Entries saved offline in order A, B, C appear in the Sheet in order A, B, C.
- AC-10.5 Relabelling an item changes only new rows; old rows and item IDs are untouched.
- AC-10.6 Saving, changing a check or note, and saving again gives two entries with the same flight_id and phase, different entry_ids, and a later saved_at on the second; the first is unchanged.
- AC-10.7 Pressing Save again with nothing changed makes no entry.
- AC-10.8 If storing any part of a Save fails, nothing of it is stored and the failure is reported.

## 11. Google account and Sheet
- Sign-in with any Google account (Rob, Dec 20): the UCSC account is the lab default; personal accounts are for flights with non-UCSC organisations.
- Each pilot logs to their own Sheet, and only to Sheets the app made (Rob, Dec 22). There is no file picker. The user picks the account and which app-made Sheet to use; the app remembers both and shows which account and Sheet are active on the Setup tab.
- Scope: `drive.file` only, so the app can see only Sheets it created.
- The iPhone and Android clients belong to one Google Cloud project, so a pilot who changes phone type should still find their Sheet (check by hand in step 8). The project must be set to "In production": in Testing status, sign-ins expire after 7 days.
- Switching account or Sheet never moves or drops entries already waiting to sync: each queued entry keeps the account and Sheet it was saved under.
- If UCSC's Google admin blocks the app, sign-in fails with a clear message and the personal account still works.
- Entries saved before any Sheet is connected wait, and go to the first Sheet connected (Rob, Dec 22).
- If a Sheet is deleted or closed to the account, its waiting entries are shown as stuck, and the pilot can send them to the current Sheet after confirming (Rob, Dec 22).
- First use of an account: create a new Sheet with the two tabs and headers, or reconnect to one the app made earlier (after a reinstall or on a new phone).

Acceptance criteria
- AC-11.1 Signing in with a second Google account and choosing its Sheet sends new entries there; entries queued before the switch still go to the Sheet they were saved under.
- AC-11.2 A refused sign-in (for example blocked by the UCSC admin) shows an error and leaves the other account usable.
- AC-11.3 On a fresh install, signing in to an account that already has an app-made Sheet offers that Sheet, and choosing it adds new rows to it without changing the old ones.
- AC-11.4 Entries saved with no Sheet connected go to the first Sheet connected; entries that already have a Sheet keep it.
- AC-11.5 Entries waiting for an unusable Sheet are shown as stuck. Confirming the button sends them, in order, to the current Sheet; cancelling changes nothing, and entries already synced stay as they were.
- AC-11.6 After connecting a Log Sheet that holds E400-261222-02, the next E400 flight that day is 03. A higher number already used on the phone stays, and other aircraft and days are not affected.

## 12. Non-functional
- Works fully offline except sync.
- All state survives app kill and relaunch. Every change is stored as it happens. A Save stores the entry, the used flight number and the tab's saved mark together or not at all, and a failed store is reported, never shown as saved.
- Taps respond with no extra delay.

## 13. Decisions and remaining notes
Decided (Rob, Dec 20):
- Q1 Stack: Expo (React Native + TypeScript) for iPhone and Android.
- Q2 Google account: any account; UCSC default, personal for non-UCSC organisations; user picks account and Sheet.
- Q3 Vehicle gear: table in section 9, kept in `config/vehicles.json`; E400 is a vendor stack like the M300; no extra payload control on the M300 for now.
- Q4 Build profiles for the custom multirotor: yes.
- Q5 Flight ID pattern AIRCRAFT-YYMMDD-NN with unique 4-character profile codes.
- Q6 Payload checks in the log: yes, with the Pre-flight entry.
- Q7 Fly tab: warn, don't lock, when Pre-flight isn't saved.
- v1 changes items only in the catalog file; editing items inside the app is a later idea, not v1.
- Q8 AirSense on the M300: yes. DJI lists it as standard equipment; row kept.

Decided (Rob, Dec 22):
- D1 A flight is one takeoff to one landing; a battery swap is a new flight.
- D2 Rob flies with an iPhone and pays for the Apple Developer Program; Android APK for colleagues and partners.
- D3 App-made Sheets only, one per pilot; no file picker, no shared Sheet, no pilot column.
- D4 New flight button; one flight at a time; no Reset on Setup.
- D5 Flight numbers are used up only by a Save or by Armed.
- D6 Soak and calibration carry over until Payload Reset, with no automatic clearing.
- D7 Unfinished Payload warns and doesn't block Save.
- D8 Saving again adds a new entry; earlier ones stay.
- D9 Armed starts the timer and sets takeoff; Landed stops it.
- D10 Flying again hides the cleaned and packed rows at a battery swap.
- D11 GPS-loss action row on the Striver Mini, E400 and custom builds, not the M300.
- D12 M300 has no flotation, seals or beacon rows, and always shows RTK.
- D13 Custom toggles cover the six optional gear items only.
- D14 If Payload is finished after Pre-flight is saved, Pre-flight can be saved again, and a reminder shows while the calibration isn't in the log. This doesn't lock Pre-flight Reset or count as an unsaved change.
- D15 Save does nothing until something has changed since the last Save, so a double tap can't log twice.
- D16 The app asks before erasing a takeoff or landing time that no Post-flight entry has yet (unchecking Armed, Fly Reset, New flight, switching vehicle).
- D17 Post-flight warns when takeoff or landing isn't recorded, and still saves. Landed tapped after the Save lets Post-flight be saved again, with a reminder until it is.
- D18 An unused flight ID takes the date it is first used, not the date New flight was pressed.
- D19 Once a Post-flight entry has a landing time, Armed can't be checked again under that flight ID; the app offers New flight.
- D20 A build profile's name and gear can change at any time. Its code can change until it is first used in a flight ID, then it's fixed. No deleting in v1.
- D21 Entries saved before any Google Sheet is connected wait on the phone and go to the first Sheet connected.
- D22 Entries stay on the phone after syncing; v1 has no delete. If the stored checklist can't be read, the app starts blank, says so and keeps the bad copy.
- D23 On a Pre row in the Sheet, `checked` and `total` count the Pre-flight rows only, since Payload has its own columns.
- D24 The app syncs only while it is open: on opening or returning to it, after each Save, and when the network returns.
- D25 Waiting entries whose Log Sheet can't be used are named as stuck, and a button sends them to the current Log Sheet after the pilot confirms. The app never moves them by itself.
- D26 Times in the Log Sheet are text like `2026-12-22T14:05:09TZ-8:00`: local time, then TZ and the offset, with no leading zero on the offset's hour.
- D27 Payload Reset asks first once the soak has started.
- D28 A read-only History page lists every flight on the phone, newest first, with its entries. It opens from a button on Setup, not a sixth tab.
- D29 One exception to the three tones: when a Save is refused, the first missing row gets a brief red flash around its border. The list scrolls so that row sits about an inch below the top.
- D30 Connecting a Log Sheet reads the flight IDs in it, so that day's numbers carry on after a reinstall instead of restarting at 01. Numbers are only ever raised.

Decided (Rob, Dec 23):
- D31 (was O16) The app's permanent ID for Apple and Google is `com.calypsomontereybay.checklist`.
- D32 (was O17) One Google account is signed in at a time. Entries for another account wait on the phone until it signs in again.
- D33 (was O18) Icons follow Rob's photos. The Striver Mini is the VTOL version: nose propeller, tail on the body. The E400 has a rear propeller, and its two lift booms carry the tail.

Open, doesn't block the build:
- Q9 and Q10 The GPS-loss row reminds the pilot to check the setting. Whether each aircraft meets the permit's "loiter on GPS loss" is for Rob to confirm; the M300 is expected to switch to ATTI.
- O3 Whether partners will need aircraft other than these four. v1 is built for the four.

## 14. Build order
1. Core types, catalog, vehicles config and vehicle filter (AC-5.1, 5.2, 5.11, 9.1, 9.2) with unit tests. AC-5.2's restart half is finished in step 5.
2. Checklist state: check, reset, save rules, Payload warning, Flying again (AC-4.x, 6.8, 6.9, 8.4, 8.6, 10.1, 10.6, 10.7).
3. Timers with injected clock, soak notification, and times in entries (AC-6.1 to 6.6, 6.10, 8.1 to 8.3, 8.5, 8.8, 8.9).
4. Flight ID, profile codes, New flight and vehicle switch (AC-5.3 to 5.10, 5.12, 5.13, 6.7, 8.7, 8.10).
5. Local storage and outbox (stored half of AC-10.2, 10.4 and 11.1; AC-10.8, 11.4; restart halves of AC-5.2, 5.3, 6.3 and 8.1).
6. Sheet row builder and Sheets sync with fake client (AC-10.2 to 10.5; the sending half of 11.1 and 11.2; the Sheet columns for AC-6.5, 6.6 and 8.3).
7. UI tabs and theme, component tests for the tab flow (AC-11.5 and the on-screen half of sections 4 to 8 and 10).
8. The drawings from section 3 (drone icons, faint grid, dashed flight path; moved here by Rob, Dec 22). Google sign-in and real Sheet (AC-11.3, 11.6; the sign-in half of 11.1 and 11.2), tested by hand on the phone. Needs a development build; Google sign-in doesn't run in Expo Go.
9. E2E flow on an Android emulator, then the iOS simulator on a Mac.
10. Builds: Android APK for direct install; iPhone build for Rob's phone under the paid Apple Developer Program, with TestFlight if other iPhones need it.
