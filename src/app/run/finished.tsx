import { Redirect, router } from 'expo-router';
import { useRef } from 'react';

import { Button } from '@/components/ui/Button';

import { useUserId } from '@/features/auth';
import { RunHeartRate } from '@/features/health-sync';
import { useProfile } from '@/features/profile';
import { RunCelebration } from '@/features/progress';
import { useFinishedRunStore } from '@/features/run-tracking';
import { useShareCardStore } from '@/features/share';
import {
  currentActiveWorkout,
  useActiveWorkoutStore,
  useCompletePlanSession,
  WorkoutCheckIn,
} from '@/features/workouts';
import { formatWorkoutLabel } from '@/lib/format';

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
  const setShareCard = useShareCardStore((s) => s.set);
  // Records and medals, as the summary shows them, for the share card.
  const badges = useRef<string[]>([]);

  if (!finished) return <Redirect href="/history" />;

  const { summary } = finished;

  function share() {
    if (!finished) return;
    setShareCard({
      startedAt: new Date(finished.summary.startedAt).toISOString(),
      distanceM: finished.summary.distanceM,
      movingTimeS: finished.summary.movingTimeS,
      route: finished.route,
      workoutLabel: formatWorkoutLabel(activeWorkout?.runSteps, activeWorkout?.title),
      badges: badges.current,
    });
    router.push('/share');
  }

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
      onBadges={(list) => {
        badges.current = list;
      }}
      primaryAction={<Button label="Compartilhar" icon="share-social" onPress={share} />}
    >
      <RunHeartRate
        run={{
          clientId: finished.localId,
          title: finished.title,
          startedAt: summary.startedAt,
          endedAt: summary.endedAt,
          distanceM: summary.distanceM,
          caloriesKcal: summary.caloriesKcal,
        }}
        allowed={healthConsent}
        birthDate={profile?.birthDate ?? null}
      />
      {activeWorkout?.forPain && healthConsent ? (
        <WorkoutCheckIn userId={userId} workoutId={activeWorkout.id} runId={finished.runId} />
      ) : null}
    </RunCelebration>
  );
}
