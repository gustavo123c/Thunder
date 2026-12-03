import { useUserId } from '@/features/auth';
import { GOAL_COPY, useProfile } from '@/features/profile';
import { PlanView } from '@/features/workouts';

export default function PlanScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const goal = profile?.mainGoal ?? null;
  return <PlanView userId={userId} goalTitle={goal ? GOAL_COPY[goal].title : null} />;
}
