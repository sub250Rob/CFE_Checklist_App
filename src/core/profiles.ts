import type { BuildProfile, Vehicles } from './types';
import { isAircraftCode } from './vehicles';

/** A code to start from: the first four letters or digits of the name. The user finishes a short one. */
export function suggestCode(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

/** Why a profile can't be saved, in words for the user. Null when it can. `others` leaves out the one being changed. */
export function profileProblem(
  { name, code }: BuildProfile,
  others: readonly BuildProfile[],
  vehicles: Vehicles,
): string | null {
  const plain = (text: string) => text.trim().toLowerCase();
  if (plain(name) === '') return 'Give the profile a name.';
  if (others.some((other) => plain(other.name) === plain(name))) return `There is already a profile called ${name.trim()}.`;
  if (!isAircraftCode(code)) return 'The code must be 4 capital letters or digits.';
  const owner = [...Object.values(vehicles), ...others].find((other) => other.code === code);
  if (owner) return `The code ${code} is already used by ${owner.name}.`;
  return null;
}
