import { useUserId } from '@/features/auth';
import { GOAL_COPY, useProfile } from '@/features/profile';
import { ManualPlanForm } from '@/features/workouts';

/** A plan built from scratch: chosen days, easy runs to edit afterwards. */
export default function ManualPlanScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  if (!profile) return null;
  return (
    <ManualPlanForm
      userId={userId}
      defaultGoal={profile.mainGoal}
      defaultLevel={profile.level ?? 'beginner'}
      goalTitle={(goal) => GOAL_COPY[goal].title}
    />
  );
}
