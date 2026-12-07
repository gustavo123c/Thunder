import { useMemo } from 'react';

import { stepsFromBlocks } from '@/domain/run-session/workout-steps';
import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { RecordView } from '@/features/run-tracking';
import { currentActiveWorkout, useActiveWorkoutStore } from '@/features/workouts';

export default function RecordScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const active = useActiveWorkoutStore((s) => s.active);
  const workout = currentActiveWorkout(active);
  // Workouts started before step-by-step tracking only have "title + minutes" blocks.
  const steps = useMemo(
    () => (workout ? (workout.runSteps ?? stepsFromBlocks(workout.steps ?? [])) : undefined),
    [workout],
  );

  return <RecordView userId={userId} weightKg={profile?.weightKg ?? null} workoutSteps={steps} />;
}
