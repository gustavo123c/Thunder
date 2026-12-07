import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { uploadStoredRun } from '../api/run-upload.api';
import { useRunControls } from '../hooks/useRunTracking';
import { runRecorder } from '../services/recorder';
import { useFinishedRunStore } from '../store/finished-run.store';
import type { StoredRun } from '../types';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/supabase-run-uploader', () => ({ supabaseRunUploader: jest.fn() }));
jest.mock('../api/run-upload.api', () => ({
  uploadStoredRun: jest.fn(),
  syncPendingRuns: jest.fn(),
}));
jest.mock('../services/recorder', () => ({
  runRecorder: { snapshot: jest.fn(), finish: jest.fn() },
  runRepository: {},
  locationTracker: {},
}));

const summary = {
  startedAt: Date.UTC(2026, 11, 7, 10),
  endedAt: Date.UTC(2026, 11, 7, 10, 30),
  distanceM: 5000,
  elapsedTimeS: 1800,
  activeTimeS: 1800,
  movingTimeS: 1750,
  avgPaceSPerKm: 350,
  bestPaceSPerKm: 320,
  elevationGainM: null,
  caloriesKcal: null,
  splits: [],
};
const finished = {
  session: { id: 'local-1', status: 'finished', periods: [] },
  userId: 'u1',
  summary,
  title: 'Corrida da manhã',
  createdAt: 0,
} as unknown as StoredRun;

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

beforeEach(() => {
  useFinishedRunStore.getState().clear();
  jest.mocked(runRecorder.snapshot).mockReturnValue({ run: null, samples: [] });
  jest.mocked(runRecorder.finish).mockResolvedValue(finished);
});

afterEach(() => queryClient.clear());

it('finishes on the device without waiting for the upload, then records its result', async () => {
  let resolveUpload: (id: string) => void = () => undefined;
  jest.mocked(uploadStoredRun).mockReturnValue(
    new Promise((resolve) => {
      resolveUpload = resolve;
    }),
  );
  const { result } = await renderHook(() => useRunControls({ userId: 'u1', weightKg: null }), {
    wrapper,
  });

  let outcome: true | undefined;
  await act(async () => {
    outcome = await result.current.finish();
  });

  // The upload is still running, yet the summary data is already there.
  expect(outcome).toBe(true);
  expect(useFinishedRunStore.getState().run).toMatchObject({
    localId: 'local-1',
    upload: 'uploading',
    runId: null,
    summary: { distanceM: 5000 },
  });

  await act(async () => resolveUpload('run-42'));
  await waitFor(() =>
    expect(useFinishedRunStore.getState().run).toMatchObject({
      upload: 'uploaded',
      runId: 'run-42',
    }),
  );
});

it('keeps the run on the device when the upload fails', async () => {
  jest.mocked(uploadStoredRun).mockRejectedValue(new Error('offline'));
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { result } = await renderHook(() => useRunControls({ userId: 'u1', weightKg: null }), {
    wrapper,
  });
  await act(async () => {
    await result.current.finish();
  });
  await waitFor(() => expect(useFinishedRunStore.getState().run?.upload).toBe('pending'));
});
