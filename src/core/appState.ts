import { canReset, clearFlight, hasUnloggedFlightTimes, newChecklist, saveTab, toggleRow } from './checklist';
import { isCodeUsed, nextFlightId } from './flightId';
import { profileProblem } from './profiles';
import type { Aircraft, AppState, BuildProfile, Entry, LogTab, SaveResult, Timestamp, Vehicle, Vehicles } from './types';

export type ProfileResult = { ok: true; state: AppState } | { ok: false; problem: string };
type SaveFailure = Extract<SaveResult, { ok: false }>;
export type AppSaveResult = { ok: true; state: AppState; entry: Entry } | SaveFailure;

/** First launch. */
export function newAppState(): AppState {
  return { chosen: null, flightId: null, checklist: newChecklist(), profiles: [], lastNumbers: {} };
}

/** The aircraft in use, with its build profile as it is now. Null until one is chosen. */
export function currentAircraft(state: AppState): Aircraft | null {
  if (state.chosen === null) return null;
  const { vehicle, profileCode } = state.chosen;
  return { vehicle, profile: state.profiles.find((profile) => profile.code === profileCode) };
}

/** Switches aircraft and starts a new flight. The custom multirotor needs a build profile's code. */
export function chooseAircraft(state: AppState, vehicle: Vehicle, profileCode: string | null = null): AppState {
  if (vehicle.code === null && !state.profiles.some((profile) => profile.code === profileCode)) {
    throw new Error(`${vehicle.name} needs a build profile`);
  }
  if (state.chosen?.vehicle.id === vehicle.id && state.chosen.profileCode === profileCode) return state;
  return newFlight({ ...state, chosen: { vehicle, profileCode } });
}

/** Starts the next flight with the same aircraft. Payload carries over. */
export function newFlight(state: AppState): AppState {
  return { ...state, flightId: null, checklist: clearFlight(state.checklist) };
}

/** True when a new flight or another aircraft would lose something that isn't in the log. */
export function mustAskFirst({ checklist }: AppState): boolean {
  return !canReset(checklist, 'pre') || !canReset(checklist, 'post') || hasUnloggedFlightTimes(checklist);
}

/** This flight's ID: permanent once used, otherwise a preview for today. Null until an aircraft is chosen. */
export function currentFlightId(state: AppState, now: Timestamp): string | null {
  return state.chosen === null ? null : withFixedId(state, now).flightId;
}

/** Taps a row. Checking Armed uses up the flight ID. */
export function tapRow(state: AppState, itemId: string, now: Timestamp): AppState {
  const checklist = toggleRow(state.checklist, itemId, now);
  const armed = checklist.flightTimes.takeoffAt !== null;
  return { ...(armed ? withFixedId(state, now) : state), checklist };
}

/** Saves a log tab. The first successful Save uses up the flight ID. */
export function save(state: AppState, tab: LogTab, entryId: string, now: Timestamp): AppSaveResult {
  const used = withFixedId(state, now);
  const result = saveTab(state.checklist, requireAircraft(state), tab, { entryId, flightId: used.flightId, savedAt: now });
  if (!result.ok) return result;
  return { ok: true, state: { ...used, checklist: result.checklist }, entry: result.entry };
}

/** The state once this flight's ID is permanent. Unchanged if it already was. */
function withFixedId(state: AppState, now: Timestamp): AppState & { flightId: string } {
  const { flightId } = state;
  if (flightId !== null) return { ...state, flightId };
  const { vehicle, profile } = requireAircraft(state);
  const { id, lastNumbers } = nextFlightId((vehicle.code ?? profile?.code) as string, state.lastNumbers, now);
  return { ...state, flightId: id, lastNumbers };
}

function requireAircraft(state: AppState): Aircraft {
  const aircraft = currentAircraft(state);
  if (aircraft === null) throw new Error('Choose an aircraft first');
  return aircraft;
}

export function createProfile(state: AppState, vehicles: Vehicles, profile: BuildProfile): ProfileResult {
  const problem = profileProblem(profile, state.profiles, vehicles);
  if (problem !== null) return { ok: false, problem };
  return { ok: true, state: { ...state, profiles: [...state.profiles, profile] } };
}

/** Changes the profile that has this code. */
export function changeProfile(state: AppState, vehicles: Vehicles, code: string, profile: BuildProfile): ProfileResult {
  const others = state.profiles.filter((other) => other.code !== code);
  const problem =
    profile.code !== code && isCodeUsed(code, state.lastNumbers)
      ? `The code ${code} is already in a flight ID, so it can't be changed.`
      : profileProblem(profile, others, vehicles);
  if (problem !== null) return { ok: false, problem };
  const { chosen } = state;
  return {
    ok: true,
    state: {
      ...state,
      profiles: state.profiles.map((existing) => (existing.code === code ? profile : existing)),
      chosen: chosen?.profileCode === code ? { ...chosen, profileCode: profile.code } : chosen,
    },
  };
}
