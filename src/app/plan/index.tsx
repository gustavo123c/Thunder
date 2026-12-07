import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { recentAveragePace } from '@/domain/insights/activity';
import { useUserId } from '@/features/auth';
import { GOAL_COPY, useProfile } from '@/features/profile';
import { useActivity } from '@/features/progress';
import { PlanView } from '@/features/workouts';

/** A plan, week by week (`?id=` for a specific one, the active plan otherwise). */
export default function PlanScreen() {
  const userId = useUserId();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: profile } = useProfile(userId);
  const activity = useActivity(userId);
  const basePace = useMemo(
    () => (activity.data ? recentAveragePace(activity.data) : null),
    [activity.data],
  );
  const goal = profile?.mainGoal ?? null;
  return (
    <PlanView
      userId={userId}
      planId={id}
      goalTitle={goal ? GOAL_COPY[goal].title : null}
      basePace={basePace}
    />
  );
}
