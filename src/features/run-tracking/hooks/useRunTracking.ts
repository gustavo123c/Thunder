import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { simplifyRoute } from '@/domain/geo/simplify';

import { syncPendingRuns, uploadStoredRun } from '../api/run-upload.api';
import { supabaseRunUploader } from '../api/supabase-run-uploader';
import { defaultRunTitle } from '../run-title';
import { locationTracker, runRecorder, runRepository } from '../services/recorder';
import { useFinishedRunStore } from '../store/finished-run.store';
import { useRunSessionStore } from '../store/run-session.store';
import type { LocationPermission, StoredRun } from '../types';

/** Query key prefix invalidated whenever runs are uploaded. */
export const RUNS_QUERY_KEY = ['runs'] as const;

/**
 * Binds the recorder to the UI store, restores an interrupted run and uploads
 * pending runs (at start and whenever the app returns to the foreground).
 * Mount once, inside the signed-in area.
 */
export function useRunTrackingBootstrap(userId: string): void {
  const setSnapshot = useRunSessionStore((s) => s.setSnapshot);
  const setReady = useRunSessionStore((s) => s.setReady);
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribe = runRecorder.subscribe(setSnapshot);
    void runRecorder
      .restore()
      .catch((error: unknown) => console.warn('[run-recorder] restore failed', error))
      .finally(setReady);
    return unsubscribe;
  }, [setSnapshot, setReady]);

  useEffect(() => {
    const sync = async () => {
      const result = await syncPendingRuns(userId, {
        repository: runRepository,
        uploader: supabaseRunUploader,
      });
      if (result.uploaded.length > 0) {
        await queryClient.invalidateQueries({ queryKey: RUNS_QUERY_KEY });
      }
    };
    const safeSync = () =>
      sync().catch((error: unknown) => console.warn('[run-sync] pending upload failed', error));
    void safeSync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void safeSync();
    });
    return () => subscription.remove();
  }, [userId, queryClient]);
}

export function useLocationPermission() {
  const [permission, setPermission] = useState<LocationPermission | null>(null);

  useEffect(() => {
    void locationTracker.getPermission().then(setPermission);
  }, []);

  const request = useCallback(async () => {
    const result = await locationTracker.requestPermission();
    setPermission(result);
    return result;
  }, []);

  return { permission, request };
}

/**
 * Uploads a just-finished run without blocking the UI: the summary screen reads its status
 * from the finished-run store. Offline, the run stays on the device and is retried later.
 */
async function uploadInBackground(finished: StoredRun, queryClient: QueryClient): Promise<void> {
  const { setUpload } = useFinishedRunStore.getState();
  try {
    const runId = await uploadStoredRun(finished, {
      repository: runRepository,
      uploader: supabaseRunUploader,
    });
    setUpload(finished.session.id, 'uploaded', runId);
    // Refresh history, feed, streak… in the background; nothing waits for it.
    void queryClient.invalidateQueries({ queryKey: RUNS_QUERY_KEY });
  } catch (uploadError) {
    console.warn('[run-controls] upload deferred', uploadError);
    setUpload(finished.session.id, 'pending');
  }
}

type Pending = 'start' | 'pause' | 'resume' | 'finish' | 'discard' | null;

export const RUN_ERROR_MESSAGES = {
  start: 'Não foi possível iniciar o GPS. Verifique se a localização está ativada.',
  generic: 'Algo deu errado. Tente novamente.',
} as const;

/** Start / pause / resume / finish actions with loading and error state for the UI. */
export function useRunControls({ userId, weightKg }: { userId: string; weightKg: number | null }) {
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const run = useCallback(async <T>(action: Exclude<Pending, null>, task: () => Promise<T>) => {
    setPending(action);
    setError(null);
    try {
      return await task();
    } catch (cause) {
      console.warn(`[run-controls] ${action} failed`, cause);
      setError(action === 'start' ? RUN_ERROR_MESSAGES.start : RUN_ERROR_MESSAGES.generic);
      return undefined;
    } finally {
      setPending(null);
    }
  }, []);

  const start = () =>
    run('start', async () => {
      await runRecorder.start(userId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true as const;
    });

  const pause = () =>
    run('pause', async () => {
      await runRecorder.pause();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    });

  const resume = () =>
    run('resume', async () => {
      await runRecorder.resume();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    });

  const discard = () => run('discard', () => runRecorder.discard());

  /**
   * Closes the run on the device (fast, no network) and starts the upload in the
   * background. The summary screen opens right away from the finished-run store.
   */
  const finish = () =>
    run('finish', async (): Promise<true> => {
      const startedAt = runRecorder.snapshot().run?.session.periods[0]?.startedAt ?? Date.now();
      const samples = runRecorder.snapshot().samples;
      const finished = await runRecorder.finish({ weightKg, title: defaultRunTitle(startedAt) });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      useFinishedRunStore.getState().set({
        localId: finished.session.id,
        title: finished.title ?? 'Corrida',
        summary: finished.summary!,
        route: simplifyRoute(samples, 5).map((s) => [s.longitude, s.latitude]),
        upload: 'uploading',
        runId: null,
      });
      void uploadInBackground(finished, queryClient);
      return true;
    });

  return { start, pause, resume, finish, discard, pending, error };
}
