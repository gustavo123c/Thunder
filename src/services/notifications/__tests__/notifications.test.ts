import { Platform } from 'react-native';

import {
  dismissOngoingNotification,
  getNotificationPermission,
  ONGOING_PREFIX,
  replaceScheduledNotifications,
  requestNotificationPermission,
  showOngoingNotification,
} from '../notifications';

// expo-notifications is required lazily, so the mock below is ready by the first call.
const mockNotifications = {
  AndroidImportance: { DEFAULT: 3, LOW: 2 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  AndroidNotificationPriority: { LOW: 'low' },
  dismissNotificationAsync: jest.fn().mockResolvedValue(undefined),
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('id'),
};
jest.mock('expo-notifications', () => mockNotifications);

beforeEach(() => jest.clearAllMocks());

describe('notifications adapter', () => {
  it('replaces only the notifications with the given prefix', async () => {
    mockNotifications.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'workout-reminder:2026-12-8' },
      { identifier: 'other:1' },
    ]);
    const at = new Date(2026, 11, 9, 7);
    await replaceScheduledNotifications('workout-reminder:', [
      {
        id: 'workout-reminder:2026-12-9',
        at,
        title: 'Treino de hoje',
        body: 'Hoje: Rodagem · 30 min',
      },
    ]);
    expect(mockNotifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockNotifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'workout-reminder:2026-12-8',
    );
    expect(mockNotifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'workout-reminder:2026-12-9',
      content: { title: 'Treino de hoje', body: 'Hoje: Rodagem · 30 min', sound: 'default' },
      trigger: { type: 'date', date: at, channelId: 'workout-reminders' },
    });
    // Shown with the app open too, without sound or badge.
    const handler = mockNotifications.setNotificationHandler.mock.calls[0]?.[0];
    if (handler) {
      const reminder = { request: { identifier: 'workout-reminder:2026-12-9' } };
      await expect(handler.handleNotification(reminder)).resolves.toMatchObject({
        shouldShowBanner: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      });
      // The ongoing run notification updates every few seconds: never a banner.
      const ongoing = { request: { identifier: `${ONGOING_PREFIX}run` } };
      await expect(handler.handleNotification(ongoing)).resolves.toMatchObject({
        shouldShowBanner: false,
        shouldShowList: true,
      });
    }
  });

  it('never throws when the native side fails', async () => {
    mockNotifications.getAllScheduledNotificationsAsync.mockRejectedValue(new Error('native'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(replaceScheduledNotifications('x:', [])).resolves.toBeUndefined();
    warn.mockRestore();
  });

  it('reads and asks for permission', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    await expect(getNotificationPermission()).resolves.toBe('undetermined');
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    await expect(getNotificationPermission()).resolves.toBe('denied');

    mockNotifications.requestPermissionsAsync.mockResolvedValue({ granted: true });
    await expect(requestNotificationPermission()).resolves.toBe(true);
    expect(mockNotifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
});

describe('ongoing notification (Android)', () => {
  const original = Platform.OS;
  beforeEach(() => Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true }));
  afterEach(() => Object.defineProperty(Platform, 'OS', { value: original, configurable: true }));

  it('shows a silent sticky notification on its own channel and updates it in place', async () => {
    await showOngoingNotification('run', 'Tiro 1 de 6 · faltam 0:42', 'Ritmo 4\'30" /km · 1,20 km');
    await showOngoingNotification('run', 'Tiro 1 de 6 · faltam 0:37', 'Ritmo 4\'31" /km · 1,22 km');
    expect(mockNotifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'run-progress',
      expect.objectContaining({ importance: 2, sound: null, enableVibrate: false }),
    );
    expect(mockNotifications.scheduleNotificationAsync).toHaveBeenLastCalledWith({
      identifier: 'ongoing:run',
      content: expect.objectContaining({
        title: 'Tiro 1 de 6 · faltam 0:37',
        sticky: true,
        sound: false,
      }),
      trigger: { channelId: 'run-progress' },
    });
    await dismissOngoingNotification('run');
    expect(mockNotifications.dismissNotificationAsync).toHaveBeenCalledWith('ongoing:run');
  });

  it('does nothing on iOS', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    await showOngoingNotification('run', 'a', 'b');
    expect(mockNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
