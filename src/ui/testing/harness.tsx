import { act, fireEvent, render, screen } from '@testing-library/react-native';

import fixture from '../../core/__tests__/fixtures/vehicles.json';
import { parseVehicles } from '../../core/vehicles';
import type { Notifier } from '../../notifications/soakAlert';
import { openStore } from '../../storage/store';
import { openNodeDb } from '../../storage/testing/nodeDb';
import { ChecklistApp } from '../ChecklistApp';
import { createSession } from '../session';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
/** 9:00 in the morning on December 22, 2026, in California. */
export const NOW = Date.parse('2026-12-22T17:00:00Z');

/** Opens the real screens on a database in memory. Pass an earlier database to reopen the app. */
export async function openApp(db = openNodeDb(':memory:')) {
  const notifier = {
    allowed: jest.fn(async () => true),
    schedule: jest.fn<Promise<void>, Parameters<Notifier['schedule']>>(async () => {}),
    cancel: jest.fn<Promise<void>, Parameters<Notifier['cancel']>>(async () => {}),
  };
  const vehicles = parseVehicles(fixture);
  const store = openStore(db, vehicles);
  let ids = 0;
  const session = createSession({ store, vehicles, notifier, now: Date.now, newId: () => `id-${Date.now()}-${++ids}` });
  const { unmount } = await render(<ChecklistApp session={session} />);
  return { db, store, session, notifier, close: unmount };
}

export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const box = (name: string | RegExp) => screen.getByRole('checkbox', { name });
export const tab = (name: string | RegExp) => screen.getByRole('tab', { name });
export const press = (element: ReturnType<typeof button>) => fireEvent.press(element);
export const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
export const goTo = (name: string) => press(tab(new RegExp(`^${name}`)));
export const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
/** Every checklist row on screen. */
export const rowNames = () => screen.getAllByRole('checkbox').map((row) => row.props.accessibilityLabel as string);

export function withFakeTime() {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());
}
