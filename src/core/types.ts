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
}
