import { renderHook } from '@testing-library/react-native';

import { hideLockScreen, showLockScreen } from '@/services/lock-screen';

import { useLockScreenProgress } from '../hooks/useLockScreenProgress';
import { useLockScreenSettings } from '../store/lock-screen.store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use import
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/services/lock-screen', () => ({
  showLockScreen: jest.fn(async () => undefined),
  hideLockScreen: jest.fn(async () => undefined),
}));
jest.mock('@/services/notifications/notifications', () => ({
  getNotificationPermission: jest.fn(async () => 'granted'),
  requestNotificationPermission: jest.fn(async () => true),
}));

type Props = {
  distanceM: number;
  activeTimeS: number;
  status: 'idle' | 'running' | 'paused';
};

function setup(initial: Props) {
  return renderHook(
    ({ distanceM, activeTimeS, status }: Props) =>
      useLockScreenProgress({ distanceM, activeTimeS, currentPaceSPerKm: 300 }, status, null),
    { initialProps: initial },
  );
}

let now = 0;
beforeEach(() => {
  jest.clearAllMocks();
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  useLockScreenSettings.setState({ enabled: true, askedPermission: true });
});
afterEach(() => jest.restoreAllMocks());

it('pushes at most every 5 s while running and at once on pause', async () => {
  const { rerender } = await setup({ distanceM: 0, activeTimeS: 0, status: 'running' });
  expect(showLockScreen).toHaveBeenCalledTimes(1);

  now += 1000;
  await rerender({ distanceM: 3, activeTimeS: 1, status: 'running' });
  now += 1000;
  await rerender({ distanceM: 6, activeTimeS: 2, status: 'running' });
  expect(showLockScreen).toHaveBeenCalledTimes(1);

  now += 4000;
  await rerender({ distanceM: 18, activeTimeS: 6, status: 'running' });
  expect(showLockScreen).toHaveBeenCalledTimes(2);

  now += 500;
  await rerender({ distanceM: 18, activeTimeS: 6, status: 'paused' });
  expect(showLockScreen).toHaveBeenCalledTimes(3);
  expect(showLockScreen).toHaveBeenLastCalledWith(
    expect.objectContaining({ title: 'Pausado · Corrida · 0,02 km' }),
  );
});

it('removes it when the run ends and stays off when disabled', async () => {
  const { rerender } = await setup({ distanceM: 0, activeTimeS: 0, status: 'running' });
  await rerender({ distanceM: 0, activeTimeS: 0, status: 'idle' });
  expect(hideLockScreen).toHaveBeenCalledTimes(1);

  jest.clearAllMocks();
  useLockScreenSettings.setState({ enabled: false });
  await setup({ distanceM: 0, activeTimeS: 0, status: 'running' });
  expect(showLockScreen).not.toHaveBeenCalled();
});
