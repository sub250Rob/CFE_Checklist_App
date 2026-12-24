import { act, fireEvent, render, screen } from '@testing-library/react-native';

import fixture from '../../core/__tests__/fixtures/vehicles.json';
import { parseVehicles } from '../../core/vehicles';
import type { Notifier } from '../../notifications/soakAlert';
import type { Sheet } from '../../storage/store';
import { openStore } from '../../storage/store';
import { openNodeDb } from '../../storage/testing/nodeDb';
import { fakeAccount } from '../../sync/testing/fakeAccount';
import { fakeSheets } from '../../sync/testing/fakeSheets';
import { ChecklistApp } from '../ChecklistApp';
import { createSession } from '../session';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
/** 9:00 in the morning on December 22, 2026, in California. */
export const NOW = Date.parse('2026-12-22T17:00:00Z');

// Counts on across reopening, so no two entries share an ID.
let ids = 0;

/**
 * Opens the real screens on a database in memory. Pass an earlier database to reopen the app.
 * `sheet` is connected first; null disconnects, and leaving it out keeps what the database has.
 */
export async function openApp(db = openNodeDb(':memory:'), sheet?: Sheet | null, google = fakeSheets(), account = fakeAccount(sheet?.account)) {
  const notifier = {
    allowed: jest.fn(async () => true),
    schedule: jest.fn<Promise<void>, Parameters<Notifier['schedule']>>(async () => {}),
    cancel: jest.fn<Promise<void>, Parameters<Notifier['cancel']>>(async () => {}),
  };
  const vehicles = parseVehicles(fixture);
  const store = openStore(db, vehicles);
  if (sheet) store.connect({ ...sheet, name: 'Calypso flight log' }, store.load().state);
  if (sheet === null) store.setAccount(null);
  const session = createSession({
    store,
    vehicles,
    notifier,
    now: Date.now,
    newId: () => `id-${Date.now()}-${++ids}`,
    client: google.client,
    google: account.google,
    setTimer: (run, ms) => {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
  });
  const { unmount } = await render(<ChecklistApp session={session} />);
  return { db, store, session, notifier, google, account, close: unmount };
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
/** Checks every row on the tab in view and types the planned time if it asks for one. */
export const checkAll = async () => {
  for (const name of rowNames()) if (!box(name).props.accessibilityState.checked) await press(box(name));
  if (screen.queryByLabelText(PLANNED)) await type(PLANNED, '25');
};
const PLANNED = 'Planned mission time, in minutes';
/** Every checklist row on screen. */
export const rowNames = () => screen.getAllByRole('checkbox').map((row) => row.props.accessibilityLabel as string);

export function withFakeTime() {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());
}
