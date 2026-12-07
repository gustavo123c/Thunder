import {
  getNotificationPermission,
  replaceScheduledNotifications,
  requestNotificationPermission,
} from '../notifications';

// expo-notifications is required lazily, so the mock below is ready by the first call.
const mockNotifications = {
  AndroidImportance: { DEFAULT: 3 },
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
      await expect(handler.handleNotification()).resolves.toMatchObject({
        shouldPlaySound: false,
        shouldSetBadge: false,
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
