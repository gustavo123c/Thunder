import { Redirect, router } from 'expo-router';

import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { RunCelebration } from '@/features/progress';
import { useFinishedRunStore } from '@/features/run-tracking';
import {
  currentActiveWorkout,
  useActiveWorkoutStore,
  useCompletePlanSession,
  WorkoutCheckIn,
} from '@/features/workouts';

const STATUS = {
  uploading: 'Salvando no servidor…',
  pending: 'Sem conexão: a corrida fica no aparelho e é enviada sozinha depois.',
  uploaded: null,
} as const;

/**
 * Post-run summary, opened the moment a run is finished. Everything on it comes from the
 * device; the upload runs in the background and only the link to the run's page waits
 * for it.
 */
export default function FinishedRunScreen() {
  const userId = useUserId();
  const finished = useFinishedRunStore((s) => s.run);
  const activeWorkout = currentActiveWorkout(useActiveWorkoutStore((s) => s.active));
  const clearWorkout = useActiveWorkoutStore((s) => s.clear);
  const completePlanSession = useCompletePlanSession(userId);
  const { data: profile } = useProfile(userId);
  // The pain check-in and the post-run questionnaire are health data: only with consent.
  const healthConsent = Boolean(profile?.healthConsentAt);

  if (!finished) return <Redirect href="/history" />;

  const { summary } = finished;

  function done() {
    if (!finished) return;
    // The run of a planned session counts for the plan; the started workout is over.
    if (activeWorkout?.planSessionKey) completePlanSession.mutate(activeWorkout.planSessionKey);
    clearWorkout();
    if (finished.runId) {
      router.replace({
        pathname: '/run/[id]',
        params: { id: finished.runId, ...(healthConsent ? { feedback: '1' } : {}) },
      });
    } else {
      router.replace('/history');
    }
  }

  return (
    <RunCelebration
      userId={userId}
      run={{
        id: finished.runId,
        localId: finished.localId,
        startedAt: new Date(summary.startedAt).toISOString(),
        distanceM: summary.distanceM,
        movingTimeS: summary.movingTimeS,
        route: finished.route,
      }}
      status={STATUS[finished.upload]}
      closeLabel={finished.runId ? 'Ver detalhes da corrida' : 'Concluir'}
      onClose={done}
    >
      {activeWorkout?.forPain && healthConsent ? (
        <WorkoutCheckIn userId={userId} workoutId={activeWorkout.id} runId={finished.runId} />
      ) : null}
    </RunCelebration>
  );
}
