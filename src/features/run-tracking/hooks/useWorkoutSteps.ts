import { useEffect } from 'react';
import { create } from 'zustand';

import { haptic } from '@/components/ui/PressableScale';
import {
  advanceCursor,
  estimateCursor,
  type RunStep,
  START_CURSOR,
  type StepCursor,
  type StepProgress,
  stepProgress,
} from '@/domain/run-session/workout-steps';
import { spokenCue, spokenStep } from '@/lib/format';
import { speak } from '@/services/speech/speech';

import { useVoiceSettings } from '../store/voice-settings.store';
import type { LiveMetrics } from './useLiveMetrics';

/** A run past this point when steps start tracking was resumed: estimate, don't replay. */
const FRESH_START_S = 5;

const useStepCursor = create<{ cursor: StepCursor | null; set: (c: StepCursor | null) => void }>(
  (set) => ({ cursor: null, set: (cursor) => set({ cursor }) }),
);

function announce(step: RunStep | null, voice: boolean) {
  haptic(step?.kind === 'work' ? 'medium' : 'success');
  if (!voice) return;
  speak(step ? spokenStep(step) : spokenCue({ kind: 'workout_done' }));
}

export type WorkoutStepsState = StepProgress & {
  /** Before the run starts: shows the first step as a preview. */
  preview: boolean;
};

/**
 * Follows the started workout step by step ("Tiro 2 de 6", "Recuperação"…): advances on
 * time or distance, buzzes and speaks when a step changes, and reports what is left.
 * Null without a workout.
 */
export function useWorkoutSteps(
  steps: readonly RunStep[],
  metrics: Pick<LiveMetrics, 'activeTimeS' | 'distanceM'>,
  status: 'idle' | 'running' | 'paused',
): WorkoutStepsState | null {
  const cursor = useStepCursor((s) => s.cursor);
  const setCursor = useStepCursor((s) => s.set);
  const voice = useVoiceSettings((s) => s.enabled);
  const { activeTimeS, distanceM } = metrics;

  useEffect(() => {
    if (status === 'idle' || steps.length === 0) {
      if (cursor) setCursor(null);
      return;
    }
    if (status !== 'running') return;
    const at = { activeTimeS, distanceM };
    const fresh = activeTimeS < FRESH_START_S;
    const current = cursor ?? (fresh ? START_CURSOR : estimateCursor(steps, at));
    const next = advanceCursor(steps, current, at);
    if (next === cursor) return;
    setCursor(next);
    if (cursor ? next.index !== cursor.index : fresh) announce(steps[next.index] ?? null, voice);
  }, [status, steps, activeTimeS, distanceM, cursor, setCursor, voice]);

  if (steps.length === 0) return null;
  if (status === 'idle' || !cursor) {
    return {
      ...stepProgress(steps, START_CURSOR, { activeTimeS: 0, distanceM: 0 }),
      preview: status === 'idle',
    };
  }
  return { ...stepProgress(steps, cursor, { activeTimeS, distanceM }), preview: false };
}
