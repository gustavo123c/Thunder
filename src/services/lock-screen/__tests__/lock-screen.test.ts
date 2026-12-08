import { Platform } from 'react-native';

import { showOngoingNotification } from '@/services/notifications/notifications';

import { hideLockScreen, resetLockScreen, showLockScreen } from '..';

const mockLive = {
  startActivity: jest.fn((_state: unknown, _config: unknown): string | undefined => 'act-1'),
  updateActivity: jest.fn(),
  stopActivity: jest.fn(),
};
jest.mock('expo-live-activity', () => mockLive);
jest.mock('@/services/notifications/notifications', () => ({
  showOngoingNotification: jest.fn(async () => undefined),
  dismissOngoingNotification: jest.fn(async () => undefined),
}));

const content = { title: 'Tiro 1 de 6 · faltam 0:42', subtitle: 'Ritmo · 1,20 km', progress: 0.1 };
const original = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  resetLockScreen();
});
afterEach(() => Object.defineProperty(Platform, 'OS', { value: original, configurable: true }));

describe('iOS Live Activity', () => {
  beforeEach(() => Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true }));

  it('starts once, then updates the same activity and ends it', async () => {
    await showLockScreen(content);
    await showLockScreen({ ...content, title: 'Tiro 1 de 6 · faltam 0:37', progress: 0.12 });
    expect(mockLive.startActivity).toHaveBeenCalledTimes(1);
    expect(mockLive.startActivity).toHaveBeenCalledWith(
      { title: content.title, subtitle: content.subtitle, progressBar: { progress: 0.1 } },
      expect.objectContaining({ progressViewTint: '#FC4C02', deepLinkUrl: '/record' }),
    );
    expect(mockLive.updateActivity).toHaveBeenCalledWith('act-1', {
      title: 'Tiro 1 de 6 · faltam 0:37',
      subtitle: content.subtitle,
      progressBar: { progress: 0.12 },
    });
    await hideLockScreen();
    expect(mockLive.stopActivity).toHaveBeenCalledWith('act-1', expect.anything());
  });

  it('has no progress bar on a free run', async () => {
    await showLockScreen({ title: 'Corrida · 1,00 km', subtitle: '5:00', progress: null });
    expect(mockLive.startActivity).toHaveBeenCalledWith(
      { title: 'Corrida · 1,00 km', subtitle: '5:00' },
      expect.anything(),
    );
  });

  it('tries again later when the system refuses the activity', async () => {
    mockLive.startActivity.mockReturnValueOnce(undefined);
    await showLockScreen(content);
    await showLockScreen(content);
    expect(mockLive.startActivity).toHaveBeenCalledTimes(2);
    expect(mockLive.updateActivity).not.toHaveBeenCalled();
  });
});

it('uses the ongoing notification on Android', async () => {
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  await showLockScreen(content);
  expect(showOngoingNotification).toHaveBeenCalledWith('run', content.title, content.subtitle);
  expect(mockLive.startActivity).not.toHaveBeenCalled();
});
