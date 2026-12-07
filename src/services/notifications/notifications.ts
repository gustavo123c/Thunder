/**
 * Local notifications (expo-notifications). The module is only loaded the first time it is
 * needed, so the app never asks for anything (or logs Expo Go warnings) while reminders are
 * off. Every call swallows native errors: a reminder that fails must never break a screen.
 */
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

let cached: NotificationsModule | null | undefined;
let handlerSet = false;

function load(): NotificationsModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-notifications') as NotificationsModule;
  } catch (error) {
    console.warn('[notifications] module unavailable', error);
    cached = null;
  }
  return cached;
}

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

const ANDROID_CHANNEL = 'workout-reminders';

export type LocalNotification = {
  /** Stable identifier; scheduling the same id again replaces it. */
  id: string;
  at: Date;
  title: string;
  body: string;
};

/** Shows reminders as a banner when they arrive with the app open (no sound or badge). */
function ensureHandler(module: NotificationsModule): void {
  if (handlerSet) return;
  handlerSet = true;
  module.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel(module: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return;
  await module.setNotificationChannelAsync(ANDROID_CHANNEL, {
    name: 'Lembretes de treino',
    importance: module.AndroidImportance.DEFAULT,
  });
}

export async function getNotificationPermission(): Promise<NotificationPermission> {
  const module = load();
  if (!module) return 'denied';
  try {
    const { granted, canAskAgain } = await module.getPermissionsAsync();
    if (granted) return 'granted';
    return canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Asks the OS for permission (shows the system prompt once); true when granted. */
export async function requestNotificationPermission(): Promise<boolean> {
  const module = load();
  if (!module) return false;
  try {
    // Android 13+ needs a channel before the prompt can appear.
    await ensureChannel(module);
    const current = await module.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await module.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return asked.granted;
  } catch {
    return false;
  }
}

/**
 * Replaces every scheduled notification whose id starts with `prefix` by `items`. Others
 * (from other features) are left alone.
 */
export async function replaceScheduledNotifications(
  prefix: string,
  items: readonly LocalNotification[],
): Promise<void> {
  const module = load();
  if (!module) return;
  try {
    ensureHandler(module);
    await ensureChannel(module);
    const scheduled = await module.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.identifier.startsWith(prefix))
        .map((n) => module.cancelScheduledNotificationAsync(n.identifier)),
    );
    for (const item of items) {
      await module.scheduleNotificationAsync({
        identifier: item.id,
        content: { title: item.title, body: item.body, sound: 'default' },
        trigger: {
          type: module.SchedulableTriggerInputTypes.DATE,
          date: item.at,
          channelId: ANDROID_CHANNEL,
        },
      });
    }
  } catch (error) {
    console.warn('[notifications] could not schedule', error);
  }
}

/** Cancels every scheduled notification whose id starts with `prefix`. */
export function cancelScheduledNotifications(prefix: string): Promise<void> {
  return replaceScheduledNotifications(prefix, []);
}
