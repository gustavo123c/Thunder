/**
 * Run progress outside the app while recording:
 * - iOS: a Live Activity (expo-live-activity; lock screen and Dynamic Island, iOS 16.2+);
 * - Android: an ongoing, silent notification (expo-notifications) on the lock screen.
 * Both need native code: nothing happens in Expo Go or in builds made before this.
 */
import { Platform } from 'react-native';

import type { LockScreenText } from '@/lib/format';
import { isExpoGo } from '@/lib/runtime';
import {
  dismissOngoingNotification,
  showOngoingNotification,
} from '@/services/notifications/notifications';

type LiveActivityModule = typeof import('expo-live-activity');

const NOTIFICATION_ID = 'run';

/** Fixed colors: the Live Activity is drawn by the system, outside the app theme. */
const ACTIVITY_CONFIG = {
  backgroundColor: '#121212',
  titleColor: '#FFFFFF',
  subtitleColor: '#A1A1AA',
  progressViewTint: '#FC4C02',
  progressViewLabelColor: '#FFFFFF',
  deepLinkUrl: '/record',
  timerType: 'digital',
} as const;

let liveActivity: LiveActivityModule | null | undefined;
let activityId: string | null = null;

function loadLiveActivity(): LiveActivityModule | null {
  if (liveActivity !== undefined) return liveActivity;
  liveActivity = null;
  if (Platform.OS !== 'ios' || isExpoGo) return liveActivity;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    liveActivity = require('expo-live-activity') as LiveActivityModule;
  } catch {
    liveActivity = null;
  }
  return liveActivity;
}

function activityState(content: LockScreenText) {
  return {
    title: content.title,
    subtitle: content.subtitle,
    ...(content.progress !== null ? { progressBar: { progress: content.progress } } : {}),
  };
}

export async function showLockScreen(content: LockScreenText): Promise<void> {
  if (Platform.OS === 'android') {
    await showOngoingNotification(NOTIFICATION_ID, content.title, content.subtitle);
    return;
  }
  const module = loadLiveActivity();
  if (!module) return;
  try {
    if (activityId) {
      module.updateActivity(activityId, activityState(content));
    } else {
      activityId = module.startActivity(activityState(content), ACTIVITY_CONFIG) || null;
    }
  } catch {
    activityId = null; // Live Activities off in Settings, or an older iOS.
  }
}

/** Ends the Live Activity (showing `final` briefly) or removes the notification. */
export async function hideLockScreen(final?: LockScreenText): Promise<void> {
  if (Platform.OS === 'android') {
    await dismissOngoingNotification(NOTIFICATION_ID);
    return;
  }
  const module = loadLiveActivity();
  const id = activityId;
  activityId = null;
  if (!module || !id) return;
  try {
    module.stopActivity(
      id,
      activityState(final ?? { title: 'Corrida', subtitle: '', progress: null }),
    );
  } catch {
    // Already ended by the system.
  }
}

/** For tests. */
export function resetLockScreen(): void {
  liveActivity = undefined;
  activityId = null;
}
