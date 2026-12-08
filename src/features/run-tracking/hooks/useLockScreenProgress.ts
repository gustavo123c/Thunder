import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { type LockScreenLast, shouldPushLockScreen } from '@/domain/run-session/lock-screen';
import { formatLockScreen } from '@/lib/format';
import { hideLockScreen, showLockScreen } from '@/services/lock-screen';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '@/services/notifications/notifications';

import { useLockScreenSettings } from '../store/lock-screen.store';
import type { LiveMetrics } from './useLiveMetrics';
import type { WorkoutStepsState } from './useWorkoutSteps';

/**
 * Mirrors the run on the lock screen while recording: the workout step, what is left of
 * it and the pace (or distance, time and pace on a free run). Pushed at most every few
 * seconds (`shouldPushLockScreen`), at once when the step or the status changes; removed
 * when the run ends.
 */
export function useLockScreenProgress(
  metrics: Pick<LiveMetrics, 'distanceM' | 'activeTimeS' | 'currentPaceSPerKm'>,
  status: 'idle' | 'running' | 'paused',
  steps: WorkoutStepsState | null,
) {
  const enabled = useLockScreenSettings((s) => s.enabled);
  const asked = useLockScreenSettings((s) => s.askedPermission);
  const markAsked = useLockScreenSettings((s) => s.markAsked);
  const last = useRef<LockScreenLast | null>(null);

  const showing = enabled && status !== 'idle';
  const content = showing
    ? formatLockScreen({
        step: steps && !steps.preview ? steps : null,
        distanceM: metrics.distanceM,
        activeTimeS: metrics.activeTimeS,
        paceSPerKm: metrics.currentPaceSPerKm,
        paused: status === 'paused',
      })
    : null;
  const key = `${steps?.index ?? -1}:${status}`;
  const title = content?.title ?? null;
  const subtitle = content?.subtitle ?? '';
  const progress = content?.progress ?? null;

  // Android 13+ shows notifications only with permission: ask once, when a run starts.
  useEffect(() => {
    if (Platform.OS !== 'android' || !enabled || status !== 'running' || asked) return;
    markAsked();
    void getNotificationPermission().then((p) =>
      p === 'undetermined' ? requestNotificationPermission() : undefined,
    );
  }, [asked, enabled, markAsked, status]);

  useEffect(() => {
    if (title === null) {
      if (last.current) {
        last.current = null;
        void hideLockScreen();
      }
      return;
    }
    const text = `${title}\n${subtitle}`;
    const now = Date.now();
    if (!shouldPushLockScreen(last.current, { key, text }, now)) return;
    last.current = { key, text, at: now };
    void showLockScreen({ title, subtitle, progress });
  }, [key, title, subtitle, progress]);

  useEffect(
    () => () => {
      if (last.current) void hideLockScreen();
    },
    [],
  );
}
