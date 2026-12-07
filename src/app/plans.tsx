import { useUserId } from '@/features/auth';
import { GOAL_COPY } from '@/features/profile';
import { PlansList } from '@/features/workouts';

/** Every plan of the runner, and the ways to start a new one. */
export default function PlansScreen() {
  const userId = useUserId();
  return <PlansList userId={userId} goalTitle={(goal) => GOAL_COPY[goal].title} />;
}
