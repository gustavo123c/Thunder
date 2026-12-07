import { useCallback } from 'react';

import { DEFAULT_BASE_PACE, toRunSteps, type Workout } from '@/domain/training/workout-model';
import { formatStepTarget } from '@/lib/format';

import { useActiveWorkoutStore } from '../active-workout.store';

/**
 * Starts a workout written step by step: the record screen follows its steps (banner and
 * voice) like a generated one. A plan session key marks that session done when the run is
 * saved.
 */
export function useStartCustomWorkout() {
  const start = useActiveWorkoutStore((s) => s.start);
  return useCallback(
    (workout: Workout, options: { basePace: number | null; planSessionKey?: string }) => {
      const runSteps = toRunSteps(workout, formatStepTarget, options.basePace ?? DEFAULT_BASE_PACE);
      start({
        id: workout.id,
        title: workout.title,
        forPain: false,
        planSessionKey: options.planSessionKey,
        steps: runSteps.map((step) => ({
          title: step.name,
          minutes: Math.max(1, Math.round(step.estimateS / 60)),
        })),
        runSteps,
      });
    },
    [start],
  );
}
