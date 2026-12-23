export type VehicleId = 'm300' | 'striver_mini' | 'e400' | 'custom';

export type GearKey =
  | 'controlSurfaces'
  | 'tb60'
  | 'seals'
  | 'flotation'
  | 'vendorCommandLink'
  | 'vendorSensorCheck'
  | 'sensorBoxes'
  | 'visionSensors'
  | 'adsbOut'
  | 'airsense'
  | 'recoveryBeacon'
  | 'rfd'
  | 'elrs'
  | 'payloadControl'
  | 'liveCamera'
  | 'rtk'
  | 'gpsLossAction';

/** `toggle` means the build profile decides. */
export type GearValue = boolean | 'toggle';

export interface Vehicle {
  id: VehicleId;
  name: string;
  /** First part of the flight ID. Null for the custom multirotor, whose build profile holds the code. */
  code: string | null;
  gear: Record<GearKey, GearValue>;
}

export type Vehicles = Record<VehicleId, Vehicle>;

export interface BuildProfile {
  name: string;
  code: string;
  /** Optional gear on this build. A key that is missing counts as off. */
  gear: Partial<Record<GearKey, boolean>>;
}

export type ChecklistTab = 'payload' | 'pre' | 'fly' | 'post';

export interface CatalogItem {
  /** Permanent once logged: never rename or reuse. */
  id: string;
  tab: ChecklistTab;
  group: string;
  label: string;
  /** Vehicles this row's wording is for. Left out means every vehicle. */
  appliesTo?: readonly VehicleId[];
  /** Shown only when the vehicle, or its build profile, has this gear. */
  optional?: GearKey;
  /** Filled in by typing a value, so tapping the row does nothing. */
  typedIn?: true;
  /** The row can't be checked until this has happened. */
  lockedUntil?: 'soak_done';
  /** Hidden on Post-flight while Flying again is on. */
  hiddenWhenFlyingAgain?: true;
}

/** The vehicle, plus its build profile if it has one. */
export interface Aircraft {
  vehicle: Vehicle;
  profile?: BuildProfile;
}

/** The two tabs that have Save. */
export type LogTab = 'pre' | 'post';

/** Checked rows by item ID. An unchecked row has no key. */
export type Checked = Readonly<Record<string, true>>;

export interface TabContent {
  checked: Checked;
  /** Notes by item ID. A row without a note has no key. */
  notes: Readonly<Record<string, string>>;
  generalNote: string;
  /** Pre-flight only. */
  plannedMinutes: number | null;
  /** Post-flight only. */
  flyingAgain: boolean;
}

/** A moment, as milliseconds since 1970. */
export type Timestamp = number;

export interface PayloadTimes {
  soakStartAt: Timestamp | null;
  calibratedAt: Timestamp | null;
}

export interface FlightTimes {
  takeoffAt: Timestamp | null;
  landingAt: Timestamp | null;
}

/** What the last saved Pre-flight entry carried. */
export interface LoggedPre {
  plannedMinutes: number | null;
  payload: Checked;
  soakEndAt: Timestamp | null;
  calibratedAt: Timestamp | null;
}

/** One flight's checklist. */
export interface Checklist {
  tabs: Readonly<Record<ChecklistTab, TabContent>>;
  /** Each log tab as it was at its last Save or Reset. A difference means unsaved changes. */
  baseline: Readonly<Record<LogTab, TabContent>>;
  payloadTimes: PayloadTimes;
  flightTimes: FlightTimes;
  /** What the last saved entries carried. Null until that tab is saved. */
  logged: { pre: LoggedPre | null; post: FlightTimes | null };
}

export interface Row {
  id: string;
  group: string;
  label: string;
  checked: boolean;
  note: string;
}

/** What the caller supplies for a Save, so core never reads the clock or makes IDs. */
export interface SaveStamp {
  entryId: string;
  flightId: string;
  savedAt: Timestamp;
}

/** The record made by one Save. A Pre-flight entry includes the Payload rows. */
export interface Entry extends SaveStamp {
  phase: LogTab;
  /** Names as they were when saved. */
  aircraft: string;
  buildProfile: string | null;
  rows: Row[];
  generalNote: string;
  plannedMinutes: number | null;
  /** Pre-flight entries only. */
  payloadTimes: (PayloadTimes & { soakEndAt: Timestamp | null }) | null;
  /** Post-flight entries only. */
  flightTimes: FlightTimes | null;
}

export type SaveResult =
  | { ok: true; checklist: Checklist; entry: Entry }
  | { ok: false; reason: 'rows_incomplete'; rowIds: string[] }
  | { ok: false; reason: 'nothing_changed' };

export type Warning =
  | 'payload_unfinished'
  | 'calibration_not_logged'
  | 'pre_flight_not_saved'
  | 'flight_times_missing'
  | 'flight_times_not_logged';

/** The aircraft in use. A custom multirotor is also identified by its build profile's code. */
export interface ChosenAircraft {
  vehicle: Vehicle;
  profileCode: string | null;
}

/** Everything the app remembers. */
export interface AppState {
  chosen: ChosenAircraft | null;
  /** This flight's permanent ID. Null until a Save or Armed uses one up. */
  flightId: string | null;
  checklist: Checklist;
  profiles: readonly BuildProfile[];
  /** The last flight number used, by aircraft code and day, such as "E400-261222". */
  lastNumbers: Readonly<Record<string, number>>;
}
