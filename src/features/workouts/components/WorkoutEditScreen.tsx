import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { findSession, setSessionWorkout } from '@/domain/training/plan-edits';
import type { PlanSession } from '@/domain/training/training-plan';
import { generateWorkout, type TrainingLevel } from '@/domain/training/workout-generator';
import {
  cloneWorkout,
  emptyWorkout,
  type Workout,
  workoutFromPlan,
} from '@/domain/training/workout-model';

import { useEditPlan, usePlanById } from '../hooks/usePlan';
import { useSavedWorkoutActions, useSavedWorkouts } from '../hooks/useSavedWorkouts';
import { WorkoutEditor } from './editor/WorkoutEditor';

const newId = () => randomUUID();

/** What the editor is opened for (from the route params). */
export type WorkoutEditTarget =
  | { kind: 'plan'; planId: string; sessionKey: string }
  | { kind: 'saved'; id: string }
  | { kind: 'new' };

type WorkoutEditScreenProps = {
  userId: string;
  level: TrainingLevel;
  basePace: number | null;
  target: WorkoutEditTarget;
};

/** The steps of a plan session that is still generated on the day, as they would be today. */
function sessionAsWorkout(session: PlanSession, level: TrainingLevel, pace: number | null) {
  if (session.workout) return cloneWorkout(session.workout, newId);
  const generated = generateWorkout({
    type: session.type,
    level,
    durationMin: session.durationMin,
    pains: [],
    recentPaceSPerKm: pace,
  });
  return workoutFromPlan(generated, newId) ?? emptyWorkout(newId);
}

/** Edit screen for a plan session, a saved workout or a new one. */
export function WorkoutEditScreen({ userId, level, basePace, target }: WorkoutEditScreenProps) {
  if (target.kind === 'plan') {
    return (
      <PlanSessionEditor
        userId={userId}
        level={level}
        basePace={basePace}
        planId={target.planId}
        sessionKey={target.sessionKey}
      />
    );
  }
  if (target.kind === 'saved') {
    return <SavedWorkoutEditor userId={userId} basePace={basePace} id={target.id} />;
  }
  return <NewWorkoutEditor userId={userId} basePace={basePace} />;
}

function Loading() {
  return (
    <View className="flex-1 gap-4 bg-ink-900 px-6 pt-6">
      <Skeleton width="70%" height={44} radius={10} />
      <Skeleton width="40%" height={24} radius={8} />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} height={56} radius={10} />
      ))}
    </View>
  );
}

function NotFound({ text }: { text: string }) {
  return (
    <View className="flex-1 justify-center gap-4 bg-ink-900 px-6">
      <Text className="text-center text-[15px] text-ink-400">{text}</Text>
      <Button label="Voltar" variant="secondary" onPress={() => router.back()} />
    </View>
  );
}

function PlanSessionEditor({
  userId,
  level,
  basePace,
  planId,
  sessionKey,
}: {
  userId: string;
  level: TrainingLevel;
  basePace: number | null;
  planId: string;
  sessionKey: string;
}) {
  const plan = usePlanById(userId, planId);
  const edit = useEditPlan(userId);
  const saved = plan.data;
  const session = saved ? findSession(saved.plan, sessionKey) : null;
  // Built once: later refetches must not reset what is being edited.
  const [initial, setInitial] = useState<Workout | null>(null);
  if (session && initial === null) {
    setInitial(sessionAsWorkout(session, saved?.plan.level ?? level, basePace));
  }

  if (plan.isPending) return <Loading />;
  if (!saved || !session) return <NotFound text="Este treino não está mais no plano." />;
  if (!initial) return <Loading />;

  return (
    <WorkoutEditor
      draftKey={`plan:${planId}:${sessionKey}`}
      initial={initial}
      basePace={basePace}
      note={
        session.workout
          ? undefined
          : 'Ao salvar, este dia passa a seguir estas etapas e deixa de se ajustar às dores marcadas no Check-up.'
      }
      saveLabel="Salvar no plano"
      onSave={(workout) => {
        const current = findSession(saved.plan, sessionKey);
        if (!current) return;
        edit(planId, {
          plan: setSessionWorkout(saved.plan, sessionKey, {
            ...workout,
            sessionType: workout.sessionType ?? current.type,
          }),
        });
        showToast('Treino do plano atualizado');
        router.back();
      }}
    />
  );
}

function SavedWorkoutEditor({
  userId,
  basePace,
  id,
}: {
  userId: string;
  basePace: number | null;
  id: string;
}) {
  const list = useSavedWorkouts(userId);
  const { save, remove } = useSavedWorkoutActions(userId);
  const entry = list.data?.find((w) => w.id === id) ?? null;
  const [initial, setInitial] = useState<Workout | null>(null);
  if (entry && initial === null) setInitial(entry.workout);

  if (list.isPending) return <Loading />;
  if (!entry) return <NotFound text="Este treino foi apagado." />;
  if (!initial) return <Loading />;

  return (
    <WorkoutEditor
      draftKey={`saved:${id}`}
      initial={initial}
      basePace={basePace}
      onSave={(workout) => {
        save(workout, entry.favorite);
        showToast('Treino salvo');
        router.back();
      }}
      footer={
        <Button
          label="Apagar treino"
          variant="ghost"
          onPress={() =>
            Alert.alert('Apagar este treino?', 'Ele sai de Meus treinos.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Apagar',
                style: 'destructive',
                onPress: () => {
                  remove(id);
                  showToast('Treino apagado');
                  router.back();
                },
              },
            ])
          }
        />
      }
    />
  );
}

function NewWorkoutEditor({ userId, basePace }: { userId: string; basePace: number | null }) {
  const { save } = useSavedWorkoutActions(userId);
  const [initial] = useState(() => emptyWorkout(newId));
  return (
    <WorkoutEditor
      draftKey="new"
      initial={initial}
      basePace={basePace}
      showTemplates
      saveLabel="Salvar em Meus treinos"
      onSave={(workout) => {
        save(workout, false);
        showToast('Treino salvo em Meus treinos');
        router.back();
      }}
    />
  );
}
