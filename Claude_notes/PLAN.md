# PLAN: build step 1, catalog, vehicles config and vehicle filter

Status: approved by Rob and built Dec 22, 2026. Not committed yet. Next: a plan for build step 2.
Spec: SPEC.md sections 5, 7, 7b, 7c, 8, 9 and 14 (step 1).

## What this step delivers
Pure code that answers one question: for this aircraft, or this custom build profile, which rows appear on each tab? No screens, storage or network yet.

## Acceptance criteria covered
| Criterion | In this step |
| --- | --- |
| AC-5.1 Each vehicle shows exactly its matrix items | Full |
| AC-5.2 Custom profile shows always-on rows plus toggled gear | Filter part only; surviving an app restart comes with storage in step 5 |
| AC-5.11 Six toggles offered, nothing else | Rule only; the Setup screen comes in step 7 |
| AC-9.1 A config edit changes the rows with no code change | Full |
| AC-9.2 A malformed or missing vehicles file fails loudly | Checking and error message; the startup error screen comes in step 7 |

## Setup, before the first test
1. Install Node (current LTS). It isn't on this Mac yet, and nothing here runs without it.
2. Create the Expo + TypeScript project at the repo root, with Jest (`jest-expo`) and ESLint. Keep the existing LICENSE, README and `Claude_notes/`.
3. Replace the Python `.gitignore` with an Expo / Node one. The current file ignores `lib/` and `build/` and doesn't ignore `node_modules/`.
4. Add a root `CLAUDE.md` that points to `Claude_notes/CLAUDE.md`, so sessions started at the repo root load the project notes.
5. Add `.claude/settings.json` with the Stop hook (typecheck and tests) from TESTING.md. The rule that blocks reading Google credentials waits until step 8, when that folder exists.

## Files
| File | Holds |
| --- | --- |
| `config/vehicles.json` | The four vehicles, their codes and gear |
| `src/core/types.ts` | Shared types |
| `src/core/catalog.ts` | Every checklist row (table below) |
| `src/core/vehicles.ts` | `parseVehicles(raw)`: checks the config and returns typed vehicles, or throws an error naming the problem |
| `src/core/visibleItems.ts` | `visibleItems(catalog, vehicle, tab, profile?)`: the rows to show, in order |
| `src/core/__tests__/` | Tests, plus a fixture copy of the config |

## How the filter works
- Each vehicle lists every gear key with `true`, `false` or `"toggle"`.
- A row shows when both are true:
  - `appliesTo` is empty or includes this vehicle. This picks vendor wording, such as DJI or Event 38.
  - `optional` is empty, or names a gear key this vehicle has. For `"toggle"`, the build profile decides, and a toggle missing from the profile counts as off.
- A row turned off this way is left out, not disabled.
- `parseVehicles` rejects: a missing file or vehicle, a missing or unknown gear key, a value other than the three above, a code that isn't 4 uppercase letters or digits, a duplicate code, and `"toggle"` on anything but the custom multirotor.

## Row catalog (please check)
**IDs are permanent once logged, so this is the time to change them.** Labels can change at any time. "All" means all four aircraft.

| ID | Label | Shows on | Gear key |
| --- | --- | --- | --- |
| `payload.lens_clean` | Lens clean | All | |
| `payload.sd_installed` | SD card installed | All | |
| `payload.soak` | Ambient temperature soak, 10 minutes | All | |
| `payload.calibrated` | Calibrated against the black box (locked until soak done) | All | |
| `pre.airframe.props` | Props: no damage, installed properly | All | |
| `pre.airframe.motors` | Motors: no damage | All | |
| `pre.airframe.airframe` | Airframe: no damage | All | |
| `pre.airframe.control_surfaces` | Control surfaces: no damage, articulate properly | Striver Mini, E400 | `controlSurfaces` |
| `pre.power.packs_installed` | Packs installed properly | All | |
| `pre.power.packs_charged` | Packs fully charged | All | |
| `pre.power.packs_condition` | No swelling or smell | All | |
| `pre.power.esc_tone` | ESC tone sounds normal | All | |
| `pre.power.tb60` | Both TB60 packs seated and warmed | M300 | `tb60` |
| `pre.recovery.seals` | All waterproof seals checked | Striver Mini, E400, custom | `seals` |
| `pre.recovery.flotation` | Flotation installed and intact | Striver Mini, E400, custom | `flotation` |
| `pre.links.dji_controller` | Controller linked (RC Plus with Pilot 2, or Smart Controller Enterprise with Pilot) | M300 | `vendorCommandLink` |
| `pre.links.e400_command` | E400 command link connected to GCS | E400 | `vendorCommandLink` |
| `pre.links.remote_id` | Remote ID on and broadcasting | All | |
| `pre.links.adsb_out` | Drone ADS-B on and broadcasting | Striver Mini, E400, custom (toggle) | `adsbOut` |
| `pre.links.airsense` | AirSense on and receiving | M300 | `airsense` |
| `pre.links.beacon` | Recovery beacon on and broadcasting | Striver Mini, E400, custom | `recoveryBeacon` |
| `pre.links.rfd` | RFD command and control link connected to GCS | Striver Mini, custom (toggle) | `rfd` |
| `pre.links.elrs` | ELRS connected to radio | Striver Mini, custom (toggle) | `elrs` |
| `pre.links.payload_control` | Extra payload control connected | E400, custom (toggle) | `payloadControl` |
| `pre.links.live_camera` | Live camera feed streaming | M300, E400, custom (toggle) | `liveCamera` |
| `pre.nav.gps` | GPS at 25 or more satellites, home point set | All | |
| `pre.nav.rtk` | RTK on and connected | Custom (toggle) | `rtk` |
| `pre.nav.rtk_dji` | RTK connected (D-RTK 2 or network RTK) | M300 | `rtk` |
| `pre.nav.barometer` | Barometer OK | All | |
| `pre.nav.gps_loss_action` | GPS-loss action checked in the GCS | Striver Mini, E400, custom | `gpsLossAction` |
| `pre.health.gyro` | Gyro: no calibration warnings in the GCS | Striver Mini, custom | `sensorBoxes` |
| `pre.health.accel` | Accelerometer: no calibration warnings in the GCS | Striver Mini, custom | `sensorBoxes` |
| `pre.health.compass` | Compass: no calibration warnings in the GCS | Striver Mini, custom | `sensorBoxes` |
| `pre.health.dji_check` | Pilot app pre-flight check shows IMU, compass and GNSS normal | M300 | `vendorSensorCheck` |
| `pre.health.e400_check` | GCS pre-flight check shows sensors normal | E400 | `vendorSensorCheck` |
| `pre.health.vision_clean` | Vision sensors clean | M300 | `visionSensors` |
| `pre.health.firmware` | Firmware up to date | Striver Mini, custom | |
| `pre.health.firmware_dji` | Aircraft, controller and battery firmware current | M300 | |
| `pre.health.firmware_e400` | E400 firmware current | E400 | |
| `pre.plan.plan_loaded` | Correct plan loaded and visible in the GCS | All | |
| `pre.plan.pad_deployed` | Launch / landing pad deployed | All | |
| `pre.plan.planned_min` | Planned mission time, in minutes (typed in) | All | |
| `fly.armed` | Armed | All | |
| `post.disarmed` | Disarm confirmed | All | |
| `post.inspected` | Airframe and props inspected | All | |
| `post.cleaned` | Airframe and props cleaned, salt wiped and dried | All | |
| `post.packed` | Packed for transport | All | |

Pre-flight rows this gives: M300 21, Striver Mini 25, E400 24, custom 21 with every toggle off and 27 with every toggle on.

## Tests to write first
1. The real `config/vehicles.json` parses.
2. Each fixed aircraft shows exactly its expected list of Pre-flight IDs, written out by hand in the test rather than worked out from the catalog. (AC-5.1)
3. Payload, Fly and Post-flight rows are the same for every aircraft. (AC-5.1)
4. A custom profile with every toggle off shows the always-on rows; each toggle adds exactly its own row. (AC-5.2)
5. An unknown key in an old profile is ignored, not a crash. (AC-5.2)
6. The toggle list for the custom multirotor is exactly RFD, ELRS, ADS-B out, RTK, extra payload control and live camera. (AC-5.11)
7. Turning off ADS-B out for the E400 in the fixture removes that row and nothing else. (AC-9.1)
8. Each kind of bad config listed above throws an error that names the vehicle and key. (AC-9.2)
9. Catalog IDs are unique, and every gear key a row uses exists in the config.

## Done when
The tests above pass, the full suite and `npx tsc --noEmit` are clean, and the command output has been shown to Rob.

## Not in this step
Checking boxes, Reset, Save, timers, flight IDs, storage, sync and screens (steps 2 to 9). Rows are defined here, but the soak lock (the catalog's `lockedUntil` field and its behaviour) is added in step 3 and Flying again in step 2.
