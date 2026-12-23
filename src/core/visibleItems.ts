import type { BuildProfile, CatalogItem, ChecklistTab, GearKey, Vehicle } from './types';

/** The rows one vehicle shows on one tab, in catalog order. Rows that don't apply are left out. */
export function visibleItems(
  catalog: readonly CatalogItem[],
  vehicle: Vehicle,
  tab: ChecklistTab,
  profile?: BuildProfile,
): CatalogItem[] {
  return catalog.filter(
    (item) =>
      item.tab === tab &&
      (!item.appliesTo || item.appliesTo.includes(vehicle.id)) &&
      (!item.optional || isFitted(vehicle, item.optional, profile)),
  );
}

/** The gear a build profile may switch on or off for this vehicle. */
export function toggleableGear(vehicle: Vehicle): GearKey[] {
  return (Object.keys(vehicle.gear) as GearKey[]).filter((key) => vehicle.gear[key] === 'toggle');
}

function isFitted(vehicle: Vehicle, key: GearKey, profile?: BuildProfile): boolean {
  const value = vehicle.gear[key];
  return value === 'toggle' ? profile?.gear[key] === true : value;
}
