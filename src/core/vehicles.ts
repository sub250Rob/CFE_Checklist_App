import type { GearKey, GearValue, Vehicle, VehicleId, Vehicles } from './types';

const VEHICLE_IDS: readonly VehicleId[] = ['m300', 'striver_mini', 'e400', 'custom'];

// A record, so adding a gear key to the type without listing it here fails the typecheck.
const GEAR: Record<GearKey, true> = {
  controlSurfaces: true,
  tb60: true,
  seals: true,
  flotation: true,
  vendorCommandLink: true,
  vendorSensorCheck: true,
  sensorBoxes: true,
  visionSensors: true,
  adsbOut: true,
  airsense: true,
  recoveryBeacon: true,
  rfd: true,
  elrs: true,
  payloadControl: true,
  liveCamera: true,
  rtk: true,
  gpsLossAction: true,
};
const GEAR_KEYS = Object.keys(GEAR) as GearKey[];

/** Checks the contents of config/vehicles.json. Throws an error naming the problem rather than guessing. */
export function parseVehicles(raw: unknown): Vehicles {
  if (!isObject(raw)) fail('the file is missing or not an object');
  const vehicles = {} as Vehicles;
  for (const id of VEHICLE_IDS) {
    const vehicle = parseVehicle(id, raw[id]);
    const twin = Object.values(vehicles).find((other) => other.code === vehicle.code);
    if (twin) fail(`${id} code ${vehicle.code} is already used by ${twin.id}`);
    vehicles[id] = vehicle;
  }
  return vehicles;
}

/** The first part of a flight ID: 4 uppercase letters or digits. */
export function isAircraftCode(code: string): boolean {
  return /^[A-Z0-9]{4}$/.test(code);
}

function parseVehicle(id: VehicleId, raw: unknown): Vehicle {
  if (!isObject(raw)) fail(`vehicle "${id}" is missing`);
  const { name, code, gear } = raw;
  if (typeof name !== 'string' || name.trim() === '') fail(`${id} needs a name`);
  if (id !== 'custom' && (typeof code !== 'string' || !isAircraftCode(code))) {
    fail(`${id} code must be 4 uppercase letters or digits, not ${JSON.stringify(code)}`);
  }
  if (id === 'custom' && code !== null) fail('custom code must be null: each build profile has its own');
  if (!isObject(gear)) fail(`${id} needs a gear list`);
  for (const key of GEAR_KEYS) {
    if (!(key in gear)) fail(`${id} gear "${key}" is missing`);
    const value = gear[key];
    if (typeof value !== 'boolean' && value !== 'toggle') {
      fail(`${id} gear "${key}" must be true, false or "toggle", not ${JSON.stringify(value)}`);
    }
    if (value === 'toggle' && id !== 'custom') {
      fail(`${id} gear "${key}" can't be "toggle": only the custom multirotor has build profiles`);
    }
  }
  for (const key of Object.keys(gear)) {
    if (!(GEAR_KEYS as string[]).includes(key)) fail(`${id} gear "${key}" is not a known gear key`);
  }
  return { id, name, code: code as string | null, gear: gear as Record<GearKey, GearValue> };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(problem: string): never {
  throw new Error(`config/vehicles.json: ${problem}`);
}
