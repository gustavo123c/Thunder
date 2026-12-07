import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { recentAveragePace } from '@/domain/insights/activity';
import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { useActivity } from '@/features/progress';
import { WorkoutEditScreen, type WorkoutEditTarget } from '@/features/workouts';

/**
 * Workout editor. `?planId=…&session=…` edits a plan session, `?saved=…` one of "Meus
 * treinos", anything else starts a new workout.
 */
export default function WorkoutEditRoute() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const activity = useActivity(userId);
  const params = useLocalSearchParams<{ planId?: string; session?: string; saved?: string }>();
  const basePace = useMemo(
    () => (activity.data ? recentAveragePace(activity.data) : null),
    [activity.data],
  );

  const target: WorkoutEditTarget =
    params.planId && params.session
      ? { kind: 'plan', planId: params.planId, sessionKey: params.session }
      : params.saved
        ? { kind: 'saved', id: params.saved }
        : { kind: 'new' };

  if (!profile) return null;
  return (
    <>
      <Stack.Screen options={{ title: target.kind === 'new' ? 'Novo treino' : 'Editar treino' }} />
      <WorkoutEditScreen
        userId={userId}
        level={profile.level ?? 'beginner'}
        basePace={basePace}
        target={target}
      />
    </>
  );
}
