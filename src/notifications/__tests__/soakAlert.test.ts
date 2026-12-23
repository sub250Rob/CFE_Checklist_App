import { newChecklist, resetTab, toggleRow } from '../../core/checklist';
import type { Checklist } from '../../core/types';
import type { Notifier } from '../soakAlert';
import { updateSoakAlert } from '../soakAlert';

const START = Date.parse('2026-12-22T09:00:00-08:00');
const TEN_MINUTES = 600_000;

/** Holds pending notifications in memory, the way the phone would. */
const fakeNotifier = (allowed = true) => {
  const pending = new Map<string, number>();
  const asked = { times: 0 };
  const notifier: Notifier = {
    allowed: async () => {
      asked.times += 1;
      return allowed;
    },
    schedule: async (id, at) => void pending.set(id, at),
    cancel: async (id) => void pending.delete(id),
  };
  return { notifier, asked, times: () => [...pending.values()] };
};

const blank = newChecklist();
const soaking = toggleRow(blank, 'payload.soak', START);

describe('AC-6.4: soak-end notification', () => {
  test('starting the soak schedules one, 10 minutes after the start', async () => {
    const phone = fakeNotifier();
    await updateSoakAlert(phone.notifier, blank, soaking);
    expect(phone.times()).toEqual([START + TEN_MINUTES]);
  });

  test('other changes neither schedule nor ask for permission', async () => {
    const phone = fakeNotifier();
    const change = async (before: Checklist, id: string) =>
      updateSoakAlert(phone.notifier, before, toggleRow(before, id, START + 1000));
    await change(blank, 'payload.lens_clean');
    await change(soaking, 'payload.sd_installed');
    await change(soaking, 'payload.soak');
    expect(phone.times()).toEqual([]);
    expect(phone.asked.times).toBe(0);
  });

  test('Payload Reset cancels it, and a new soak schedules a new one', async () => {
    const phone = fakeNotifier();
    await updateSoakAlert(phone.notifier, blank, soaking);
    const cleared = resetTab(soaking, 'payload');
    await updateSoakAlert(phone.notifier, soaking, cleared);
    expect(phone.times()).toEqual([]);
    const later = START + 3 * TEN_MINUTES;
    await updateSoakAlert(phone.notifier, cleared, toggleRow(cleared, 'payload.soak', later));
    expect(phone.times()).toEqual([later + TEN_MINUTES]);
  });

  test('without permission it schedules nothing and does not fail', async () => {
    const phone = fakeNotifier(false);
    await expect(updateSoakAlert(phone.notifier, blank, soaking)).resolves.toBeUndefined();
    expect(phone.times()).toEqual([]);
  });
});
