import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import type { HealthAdapter, HealthWorkout } from '@/services/health';

import { HealthIntegrationRow } from '../components/HealthIntegrationRow';
import { RunHeartRate } from '../components/RunHeartRate';
import { useHealthSyncConsent } from '../hooks/useHealthIntegration';
import { useHealthSyncStore } from '../store/health-sync.store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use import
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const adapter = {
  platform: 'apple_health',
  isAvailable: jest.fn(async (): Promise<boolean> => true),
  requestPermissions: jest.fn(async (): Promise<boolean> => true),
  saveWorkout: jest.fn(async () => undefined),
  readHeartRate: jest.fn(async () => [] as { time: number; bpm: number }[]),
} satisfies HealthAdapter;
let mockAdapter: HealthAdapter | null = adapter;
jest.mock('@/services/health', () => ({
  getHealthAdapter: () => mockAdapter,
  healthAppName: (p: string) => (p === 'apple_health' ? 'Apple Saúde' : 'Health Connect'),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const start = Date.UTC(2026, 11, 8, 10, 0, 0);
const run: HealthWorkout = {
  clientId: 'local-1',
  title: 'Corrida da manhã',
  startedAt: start,
  endedAt: start + 30 * 60_000,
  distanceM: 5000,
  caloriesKcal: 320,
};

beforeEach(async () => {
  jest.clearAllMocks();
  adapter.readHeartRate.mockResolvedValue([]);
  adapter.requestPermissions.mockResolvedValue(true);
  mockAdapter = adapter;
  await AsyncStorage.clear();
  useHealthSyncStore.setState({ enabled: false, savedRunIds: [] });
});
afterEach(() => queryClient.clear());

describe('HealthIntegrationRow', () => {
  it('asks for the permissions only when turned on', async () => {
    await render(<HealthIntegrationRow />, { wrapper });
    expect(screen.getByText('Apple Saúde')).toBeOnTheScreen();
    expect(adapter.requestPermissions).not.toHaveBeenCalled();

    await fireEvent(screen.getByTestId('health-sync-toggle'), 'valueChange', true);
    await waitFor(() => expect(useHealthSyncStore.getState().enabled).toBe(true));
    expect(adapter.isAvailable).toHaveBeenCalled();
    expect(adapter.requestPermissions).toHaveBeenCalled();

    await fireEvent(screen.getByTestId('health-sync-toggle'), 'valueChange', false);
    expect(useHealthSyncStore.getState().enabled).toBe(false);
  });

  it('stays off when the permission is denied', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    adapter.requestPermissions.mockResolvedValueOnce(false);
    await render(<HealthIntegrationRow />, { wrapper });
    await fireEvent(screen.getByTestId('health-sync-toggle'), 'valueChange', true);
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Permissão não concedida', expect.any(String)),
    );
    expect(useHealthSyncStore.getState().enabled).toBe(false);
  });

  it('is disabled without the native integration (Expo Go)', async () => {
    mockAdapter = null;
    await render(<HealthIntegrationRow />, { wrapper });
    expect(screen.getByTestId('health-sync-toggle')).toBeDisabled();
    expect(screen.getByText(/não no Expo Go/)).toBeOnTheScreen();
  });
});

describe('RunHeartRate', () => {
  const sample = (s: number, bpm: number) => ({ time: start + s * 1000, bpm });

  it('shows nothing and saves nothing while the integration is off', async () => {
    await render(<RunHeartRate run={run} allowed birthDate={null} />, { wrapper });
    expect(screen.queryByTestId('run-heart-rate')).toBeNull();
    expect(adapter.saveWorkout).not.toHaveBeenCalled();
  });

  it('needs the health-data consent', async () => {
    useHealthSyncStore.setState({ enabled: true });
    await render(<RunHeartRate run={run} allowed={false} birthDate={null} />, { wrapper });
    expect(screen.queryByTestId('run-heart-rate')).toBeNull();
    expect(adapter.saveWorkout).not.toHaveBeenCalled();
    expect(adapter.readHeartRate).not.toHaveBeenCalled();
  });

  it('saves the run once and shows the average, peak and zones', async () => {
    useHealthSyncStore.setState({ enabled: true });
    adapter.readHeartRate.mockResolvedValue([
      sample(0, 120),
      sample(30, 150),
      sample(60, 170),
      sample(90, 172),
    ]);
    const { rerender } = await render(<RunHeartRate run={run} allowed birthDate="1996-12-01" />, {
      wrapper,
    });
    expect(await screen.findByTestId('heart-rate-avg')).toHaveTextContent('153 bpm');
    expect(screen.getByTestId('heart-rate-max')).toHaveTextContent('172 bpm');
    // Max 187 bpm (age 30): 120 → Z2, 150 → Z4, 170/172 → Z5.
    expect(screen.getByTestId('heart-rate-zone-5')).toHaveTextContent(/01:00/);
    expect(adapter.readHeartRate).toHaveBeenCalledWith(run.startedAt, run.endedAt);

    await waitFor(() => expect(useHealthSyncStore.getState().savedRunIds).toEqual(['local-1']));
    await rerender(<RunHeartRate run={{ ...run }} allowed birthDate="1996-12-01" />);
    expect(adapter.saveWorkout).toHaveBeenCalledTimes(1);
    expect(adapter.saveWorkout).toHaveBeenCalledWith(run);
  });

  it('explains a run without heart rate and can read it again', async () => {
    useHealthSyncStore.setState({ enabled: true, savedRunIds: ['local-1'] });
    await render(<RunHeartRate run={run} allowed birthDate={null} />, { wrapper });
    expect(await screen.findByText(/Nenhuma frequência cardíaca/)).toBeOnTheScreen();
    expect(adapter.saveWorkout).not.toHaveBeenCalled(); // already in the health app
    adapter.readHeartRate.mockResolvedValue([sample(0, 140), sample(20, 142), sample(40, 141)]);
    await fireEvent.press(screen.getByTestId('heart-rate-refresh'));
    expect(await screen.findByTestId('heart-rate-avg')).toHaveTextContent('141 bpm');
    expect(screen.getByText(/data de nascimento/)).toBeOnTheScreen();
  });
});

describe('useHealthSyncConsent', () => {
  it('turns the integration off when the consent is revoked', async () => {
    useHealthSyncStore.setState({ enabled: true });
    const { rerender } = await renderHook(
      ({ allowed }: { allowed: boolean | undefined }) => useHealthSyncConsent(allowed),
      { initialProps: { allowed: undefined as boolean | undefined } },
    );
    expect(useHealthSyncStore.getState().enabled).toBe(true);
    await rerender({ allowed: false });
    expect(useHealthSyncStore.getState().enabled).toBe(false);
  });
});
