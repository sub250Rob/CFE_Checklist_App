import { act, screen } from '@testing-library/react-native';

import { tapRow } from '../../core/appState';
import { box, button, goTo, MINUTE, openApp, press, rowNames, tab, type, withFakeTime, wait } from '../testing/harness';

withFakeTime();

const openPreFlight = async () => {
  const app = await openApp();
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  return app;
};
/** Checks every row but the ones named, and types the planned time. */
const checkAllBut = async (session: Awaited<ReturnType<typeof openApp>>['session'], ...skip: string[]) => {
  for (const name of rowNames()) if (!skip.includes(name) && !box(name).props.accessibilityState.checked) await press(box(name));
  await type('Planned mission time, in minutes', '25');
};
const MOTORS = 'Motors: no damage';

test('the planned time is a row done by typing whole minutes', async () => {
  const { session } = await openPreFlight();
  await type('Planned mission time, in minutes', '2x5');
  expect(session.view().state.checklist.tabs.pre.plannedMinutes).toBe(25);
  expect(tab('Pre-flight 1/24')).toBeOnTheScreen();
  await type('Planned mission time, in minutes', '');
  expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
  await type('Planned mission time, in minutes', '0');
  expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
});

test('AC-10.1: Save says how many rows are missing, outlines them, and a note fixes one', async () => {
  const { session, store } = await openPreFlight();
  await checkAllBut(session, MOTORS, 'Barometer OK');
  expect(screen.queryByText(/a check or a note/)).toBeNull();
  await press(button('Save'));
  expect(screen.getByText('2 rows need a check or a note.')).toBeOnTheScreen();
  expect(box(MOTORS)).toHaveProp('accessibilityHint', 'Needs a check or a note');
  expect(box('ESC tone sounds normal')).not.toHaveProp('accessibilityHint');
  expect(store.entries()).toEqual([]);

  await press(button(`Note for ${MOTORS}`));
  await type(`Note: ${MOTORS}`, 'nick on motor 3');
  expect(screen.getByText('1 row needs a check or a note.')).toBeOnTheScreen();
  await press(box('Barometer OK'));
  expect(screen.queryByText(/a check or a note/)).toBeNull();
  await press(button('Save'));
  expect(store.entries()[0].entry.rows).toContainEqual(expect.objectContaining({ label: MOTORS, checked: false, note: 'nick on motor 3' }));
  expect(screen.getByText(/^Saved 09:00/)).toBeOnTheScreen();
});

test('a note stays in view, and the note button hides an empty one again', async () => {
  await openPreFlight();
  await press(button(`Note for ${MOTORS}`));
  await press(button(`Note for ${MOTORS}`));
  expect(screen.queryByLabelText(`Note: ${MOTORS}`)).toBeNull();
  await press(button(`Note for ${MOTORS}`));
  await type(`Note: ${MOTORS}`, 'nick');
  await press(button(`Note for ${MOTORS}`));
  expect(screen.getByLabelText(`Note: ${MOTORS}`)).toHaveDisplayValue('nick');
});

test('AC-4.3 and AC-10.7: Save and Reset follow what is unsaved', async () => {
  const { session, store } = await openPreFlight();
  expect(button('Save')).toBeDisabled();
  await checkAllBut(session);
  await type('General notes', 'windy');
  expect(button('Reset')).toBeDisabled();
  expect(button('Save')).toBeEnabled();
  await press(button('Save'));
  expect(button('Save')).toBeDisabled();
  expect(store.entries()[0].entry).toMatchObject({ generalNote: 'windy', plannedMinutes: 25, flightId: 'E400-261222-01' });

  await press(button('Reset'));
  expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
  expect(screen.getByLabelText('General notes')).toHaveDisplayValue('');
  expect(store.entries()).toHaveLength(1);
});

test('AC-10.6: saving again after a change lists a second entry', async () => {
  const { session, store } = await openPreFlight();
  await checkAllBut(session);
  await press(button('Save'));
  await wait(5 * MINUTE);
  await type('General notes', 'wind picking up');
  await press(button('Save'));
  expect(screen.getAllByText(/^Saved/).map((line) => line.props.children)).toEqual([
    'Saved 09:00, waiting to sync',
    'Saved 09:05, waiting to sync',
  ]);
  expect(new Set(store.entries().map((s) => s.entry.entryId)).size).toBe(2);
});

test('a refused Save does not carry its outlines over to the next flight', async () => {
  await openPreFlight();
  await press(box(MOTORS));
  await press(button('Save'));
  expect(screen.getByText('23 rows need a check or a note.')).toBeOnTheScreen();
  await goTo('Setup');
  await press(button('New flight'));
  await press(button('Clear and start new flight'));
  await goTo('Pre-flight');
  expect(screen.queryByText(/a check or a note/)).toBeNull();
});

test('saved entries are listed again after reopening, without the Post-flight ones', async () => {
  const { session, db, close } = await openPreFlight();
  await checkAllBut(session);
  await press(button('Save'));
  await wait(MINUTE);
  await act(async () => {
    for (const id of ['disarmed', 'inspected', 'cleaned', 'packed']) session.change((s) => tapRow(s, `post.${id}`, 0));
    expect(session.save('post')).toEqual({ ok: true });
  });
  await close();
  await openApp(db);
  await goTo('Pre-flight');
  expect(screen.getAllByText(/^Saved/).map((line) => line.props.children)).toEqual(['Saved 09:00, waiting to sync']);
});

test("the list shows only this flight's entries", async () => {
  const { session } = await openPreFlight();
  await checkAllBut(session);
  await press(button('Save'));
  await goTo('Setup');
  await press(button('DJI M300'));
  await goTo('Pre-flight');
  expect(screen.queryByText(/^Saved/)).toBeNull();
});

test('AC-10.8: a Save that cannot be stored is reported and not listed', async () => {
  const { session, db } = await openPreFlight();
  await checkAllBut(session);
  db.exec('ALTER TABLE entries RENAME TO broken');
  await press(button('Save'));
  expect(screen.getByText(/couldn't store that/)).toBeOnTheScreen();
  expect(screen.queryByText(/^Saved/)).toBeNull();
  expect(button('Save')).toBeEnabled();
  db.exec('ALTER TABLE broken RENAME TO entries');
  await press(button('Save'));
  expect(screen.getByText(/^Saved/)).toBeOnTheScreen();
  expect(screen.queryByText(/couldn't store that/)).toBeNull();
});

test('two changes made before the screen redraws both count', async () => {
  const { session } = await openPreFlight();
  await act(async () => {
    session.change((s) => tapRow(s, 'pre.airframe.props', 0));
    session.change((s) => tapRow(s, 'pre.airframe.motors', 0));
  });
  expect(tab('Pre-flight 2/24')).toBeOnTheScreen();
});
