import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import type { Notifier } from './soakAlert';

const CHANNEL = 'timers';

// Without this, a notification that arrives while the app is open is not shown.
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** The phone's real notifications. The only file that uses expo-notifications. */
export const expoNotifier: Notifier = {
  async allowed() {
    // Android 13 and later only show the permission prompt once a channel exists.
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync(CHANNEL, {
        name: 'Timers',
        importance: AndroidImportance.HIGH,
      });
    }
    return (await requestPermissionsAsync()).granted;
  },

  async schedule(id, at, title, body) {
    await scheduleNotificationAsync({
      identifier: id,
      content: { title, body, sound: true },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  },

  cancel: (id) => cancelScheduledNotificationAsync(id),
};
