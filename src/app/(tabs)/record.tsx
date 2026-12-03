import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { RecordView } from '@/features/run-tracking';
import { currentActiveWorkout, useActiveWorkoutStore } from '@/features/workouts';

export default function RecordScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const active = useActiveWorkoutStore((s) => s.active);
  const workout = currentActiveWorkout(active);

  return (
    <RecordView
      userId={userId}
      weightKg={profile?.weightKg ?? null}
      workoutSteps={workout?.steps}
    />
  );
}
