import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { expoNotifier } from '../expoNotifier';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationHandler: jest.fn(),
}));

const mocked = jest.mocked(Notifications);
// Read before anything clears it: the handler is set when the module loads.
const handler = mocked.setNotificationHandler.mock.calls[0]?.[0];

beforeEach(() => jest.clearAllMocks());

test('the alert shows and sounds even with the app open', async () => {
  expect(await handler?.handleNotification({} as Notifications.Notification)).toMatchObject({
    shouldShowBanner: true,
    shouldPlaySound: true,
  });
});

test('permission is whatever the phone answers', async () => {
  expect(await expoNotifier.allowed()).toBe(true);
  mocked.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as Notifications.NotificationPermissionsStatus);
  expect(await expoNotifier.allowed()).toBe(false);
});

test('schedules at the exact moment and cancels by the same ID', async () => {
  await expoNotifier.schedule('soak', 1_800_000_000_000, 'Soak done', 'Calibrate now');
  expect(mocked.scheduleNotificationAsync).toHaveBeenCalledWith({
    identifier: 'soak',
    content: { title: 'Soak done', body: 'Calibrate now', sound: true },
    trigger: { type: 'date', date: 1_800_000_000_000, channelId: 'timers' },
  });
  await expoNotifier.cancel('soak');
  expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('soak');
});

test('on Android the channel exists before permission is asked, or the prompt never appears', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  await expoNotifier.allowed();
  os.restore();
  expect(mocked.setNotificationChannelAsync).toHaveBeenCalledWith('timers', { name: 'Timers', importance: 6 });
  expect(mocked.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(
    mocked.requestPermissionsAsync.mock.invocationCallOrder[0],
  );
});
