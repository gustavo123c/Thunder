import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { showToast } from '@/components/ui/Toast';
import type { BodyRegion, BodySide, PainEntry } from '@/domain/health/body-regions';
import type { Recurrence } from '@/domain/health/pain-history';
import { expandWorkout } from '@/domain/run-session/workout-steps';
import { type GoalSuggestion, suggestionsForGoal } from '@/domain/training/goal-suggestions';
import { planToday } from '@/domain/training/plan-today';
import { dayOffset, type PlanSession } from '@/domain/training/training-plan';
import type {
  RunWorkoutType,
  TrainingLevel,
  WorkoutDuration,
  WorkoutPlan,
} from '@/domain/training/workout-generator';
import { cloneWorkout, type Workout, workoutFromPlan } from '@/domain/training/workout-model';
import type { RunnerGoal } from '@/domain/types/profile';
import { formatList, formatPace, formatRegion } from '@/lib/format';
import { duration as motionDuration } from '@/theme/motion';

import { useActiveWorkoutStore } from '../active-workout.store';
import type { SavedPlan } from '../api/plans.api';
import type { SavedWorkout } from '../api/workouts.api';
import { findReturningPain, recentDiscomfortRegions } from '../feedback';
import { useSavedWorkoutActions, useSavedWorkouts } from '../hooks/useSavedWorkouts';
import { usePlan } from '../hooks/usePlan';
import { useStartCustomWorkout } from '../hooks/useStartCustomWorkout';
import { useDeleteWorkout, useGenerateWorkout, useRecentWorkouts } from '../hooks/useWorkouts';
import { CustomWorkoutView, type WorkoutAction } from './CustomWorkoutView';
import { BuildTab } from './training/BuildTab';
import { GeneratedWorkoutSheet } from './training/GeneratedWorkoutSheet';
import { MyWorkoutsTab } from './training/MyWorkoutsTab';
import { type SessionChoice } from './training/session-copy';
import { SuggestionsTab } from './training/SuggestionsTab';
import { TodayHero } from './training/TodayHero';

type CurrentWorkout = { id: string; plan: WorkoutPlan; planSessionKey?: string };
/** A workout written step by step: one of "Meus treinos" or a plan session with steps. */
type CustomWorkout =
  { source: 'saved'; id: string } | { source: 'plan'; workout: Workout; planSessionKey: string };

/** A recurring pain that already had an adapted workout, with the way to repeat it. */
export type ReturningPain = {
  region: BodyRegion;
  side: BodySide;
  count: number;
  onRepeat: () => void;
};

type TrainingTab = 'suggestions' | 'build' | 'mine' | 'body';

const TABS = [
  { value: 'suggestions', label: 'Sugestões' },
  { value: 'build', label: 'Montar' },
  { value: 'mine', label: 'Meus treinos' },
] as const satisfies readonly { value: TrainingTab; label: string }[];

const TABS_WITH_BODY = [...TABS, { value: 'body', label: 'Corpo' }] as const satisfies readonly {
  value: TrainingTab;
  label: string;
}[];

/** Highlighted when the profile has no goal to suggest from. */
const DEFAULT_SUGGESTION: GoalSuggestion = {
  type: 'easy',
  durationMin: 30,
  reason: 'Corrida leve e contínua, a base de qualquer meta.',
};

const newId = () => randomUUID();

type WorkoutBuilderProps = {
  userId: string;
  defaultLevel: TrainingLevel;
  pains: readonly PainEntry[];
  recentPaceSPerKm: number | null;
  /** Profile goal; drives the suggested sessions. */
  goal?: RunnerGoal | null;
  /** Pains reported repeatedly in the last 30 days (from the pain history). */
  recurring?: readonly Recurrence[];
  /**
   * The status lines above the highlight (pains, questionnaire), composed by the screen.
   * Receives the recurring pain that can repeat its adapted workout, if any.
   */
  status?: (returning: ReturningPain | null) => ReactNode;
  /** Content of the "Corpo" tab (the body check-up), composed by the screen. */
  body?: ReactNode;
};

/**
 * The training tab: status lines, today's highlight (plan session or suggestion) and the tabs
 * Sugestões · Montar · Meus treinos (· Corpo, when the screen passes `body`); a chosen workout
 * opens its sheet in place.
 */
export function WorkoutBuilder({
  userId,
  defaultLevel,
  pains,
  recentPaceSPerKm,
  goal = null,
  recurring = [],
  status,
  body,
}: WorkoutBuilderProps) {
  const [type, setType] = useState<SessionChoice>('intervals');
  const [customGoal, setCustomGoal] = useState('');
  const [level, setLevel] = useState<TrainingLevel>(defaultLevel);
  const [duration, setDuration] = useState<WorkoutDuration>(30);
  const [current, setCurrent] = useState<CurrentWorkout | null>(null);
  const [custom, setCustom] = useState<CustomWorkout | null>(null);
  const [tab, setTab] = useState<TrainingTab>('suggestions');
  // UI only: the full reason of a picked suggestion and whether the sheet came from "Recentes".
  const [currentReason, setCurrentReason] = useState<string | null>(null);
  const [fromRecent, setFromRecent] = useState(false);
  const generate = useGenerateWorkout(userId);
  const recent = useRecentWorkouts(userId);
  const remove = useDeleteWorkout(userId);
  const startWorkout = useActiveWorkoutStore((s) => s.start);
  const startCustom = useStartCustomWorkout();
  const mine = useSavedWorkouts(userId);
  const mineActions = useSavedWorkoutActions(userId);
  const activePlan = usePlan(userId);

  const saved = useMemo(() => recent.data ?? [], [recent.data]);

  // Regions where a recent workout still left discomfort → the generator goes easier.
  const discomfortRegions = useMemo(() => recentDiscomfortRegions(saved), [saved]);

  // A recurring pain that is open right now and already had a workout adapted for it.
  const returning = useMemo(
    () => findReturningPain(recurring, pains, saved),
    [pains, recurring, saved],
  );

  const suggestions = useMemo(() => (goal ? suggestionsForGoal(goal, level) : []), [goal, level]);

  function handleSuggestion(suggestion: GoalSuggestion) {
    setType(suggestion.type);
    setDuration(suggestion.durationMin);
    handleGenerate(suggestion);
  }

  function handleGenerate(suggestion?: GoalSuggestion) {
    const sessionType = suggestion?.type ?? type;
    generate.mutate(
      {
        type: sessionType,
        customGoal: sessionType === 'custom' ? customGoal.trim() : undefined,
        level,
        durationMin: suggestion?.durationMin ?? duration,
        pains,
        recentPaceSPerKm,
        discomfortRegions,
      },
      { onSuccess: setCurrent },
    );
  }

  function handlePlanSession(session: PlanSession) {
    // Written steps are run as they are; otherwise the workout is built now, for today.
    if (session.workout) {
      setCustom({ source: 'plan', workout: session.workout, planSessionKey: session.key });
      return;
    }
    generate.mutate(
      {
        type: session.type,
        level,
        durationMin: session.durationMin,
        pains,
        recentPaceSPerKm,
        discomfortRegions,
      },
      { onSuccess: (workout) => setCurrent({ ...workout, planSessionKey: session.key }) },
    );
  }

  function handleStart(workout: CurrentWorkout) {
    startWorkout({
      id: workout.id,
      title: workout.plan.title,
      planSessionKey: workout.planSessionKey,
      forPain: pains.length > 0,
      steps: workout.plan.blocks.map((block) => ({ title: block.title, minutes: block.minutes })),
      runSteps: expandWorkout(workout.plan),
    });
    router.navigate('/record');
  }

  function saveGenerated(plan: WorkoutPlan) {
    const workout = workoutFromPlan(plan, newId);
    if (!workout) return;
    mineActions.save(workout, false);
    showToast('Salvo em Meus treinos');
  }

  function openSheet(workout: CurrentWorkout, options: { reason?: string; recent?: boolean } = {}) {
    setCurrentReason(options.reason ?? null);
    setFromRecent(options.recent ?? false);
    setCurrent(workout);
  }

  function confirmDeleteGenerated(workout: SavedWorkout) {
    Alert.alert('Apagar este treino?', 'Essa ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () =>
          remove.mutate(workout.id, {
            onSuccess: () => {
              if (current?.id === workout.id) setCurrent(null);
              showToast('Treino apagado');
            },
            onError: () =>
              Alert.alert('Não foi possível apagar', 'Verifique sua conexão e tente de novo.'),
          }),
      },
    ]);
  }

  if (custom) {
    const entry =
      custom.source === 'saved' ? (mine.data ?? []).find((w) => w.id === custom.id) : undefined;
    const workout = custom.source === 'saved' ? entry?.workout : custom.workout;
    if (workout) {
      const actions: WorkoutAction[] = entry
        ? [
            {
              label: 'Editar',
              icon: 'create-outline',
              testID: 'custom-edit',
              onPress: () =>
                router.push({ pathname: '/workout/edit', params: { saved: entry.id } }),
            },
            {
              label: entry.favorite ? 'Desfavoritar' : 'Favoritar',
              icon: entry.favorite ? 'star' : 'star-outline',
              testID: 'custom-favorite',
              onPress: () => mineActions.save(entry.workout, !entry.favorite),
            },
            {
              label: 'Duplicar',
              icon: 'copy-outline',
              testID: 'custom-duplicate',
              onPress: () => {
                const copy = cloneWorkout(entry.workout, newId);
                mineActions.save({ ...copy, title: `${copy.title} (cópia)`.slice(0, 60) }, false);
                showToast('Treino duplicado em Meus treinos');
              },
            },
            {
              label: 'Apagar',
              icon: 'trash-outline',
              danger: true,
              testID: 'custom-delete',
              onPress: () =>
                Alert.alert('Apagar este treino?', 'Ele sai de Meus treinos.', [
                  { text: 'Cancelar', style: 'cancel' },
                  {
                    text: 'Apagar',
                    style: 'destructive',
                    onPress: () => {
                      setCustom(null);
                      mineActions.remove(entry.id);
                      showToast('Treino apagado');
                    },
                  },
                ]),
            },
          ]
        : [];
      return (
        <CustomWorkoutView
          workout={workout}
          basePace={recentPaceSPerKm}
          eyebrow={custom.source === 'plan' ? 'Do seu plano' : 'Meus treinos'}
          onBack={() => setCustom(null)}
          actions={actions}
          onStart={() => {
            startCustom(workout, {
              basePace: recentPaceSPerKm,
              planSessionKey: custom.source === 'plan' ? custom.planSessionKey : undefined,
            });
            router.navigate('/record');
          }}
        />
      );
    }
  }

  if (current) {
    const recentEntry = fromRecent ? saved.find((w) => w.id === current.id) : undefined;
    return (
      <GeneratedWorkoutSheet
        plan={current.plan}
        withPain={pains.length > 0}
        reason={currentReason}
        context={workoutContext(recentPaceSPerKm, pains, discomfortRegions.length > 0)}
        onSave={() => saveGenerated(current.plan)}
        onBack={() => setCurrent(null)}
        onStart={() => handleStart(current)}
        onDelete={recentEntry ? () => confirmDeleteGenerated(recentEntry) : undefined}
      />
    );
  }

  const planActive = Boolean(activePlan.data);
  const hero = suggestions[0] ?? DEFAULT_SUGGESTION;
  // Alternatives never repeat the highlight: today's plan session type, or the first suggestion.
  const heroType = planActive ? planSessionType(activePlan.data) : hero.type;
  const alternatives = suggestions.filter((s) => s.type !== heroType);

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="gap-7 pb-12 pt-3"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {status ? (
        <View>
          {status(
            returning
              ? {
                  region: returning.recurrence.region,
                  side: returning.recurrence.side,
                  count: returning.recurrence.count,
                  onRepeat: () =>
                    openSheet({ id: returning.previous.id, plan: returning.previous.plan }),
                }
              : null,
          )}
        </View>
      ) : null}

      <TodayHero
        userId={userId}
        basePace={recentPaceSPerKm}
        busy={generate.isPending}
        suggestion={hero}
        onStartSession={handlePlanSession}
        onStartSuggestion={(suggestion) => {
          setCurrentReason(suggestion.reason);
          handleSuggestion(suggestion);
        }}
      />

      <View className="gap-5">
        <SegmentedControl
          variant="underline"
          role="tab"
          accessibilityLabel="Treinos"
          testIDPrefix="training-tab"
          options={body ? TABS_WITH_BODY : TABS}
          value={tab}
          onChange={setTab}
        />
        <Animated.View key={tab} entering={FadeIn.duration(motionDuration.fast)}>
          {tab === 'suggestions' ? (
            <SuggestionsTab
              key={planActive ? 'plan' : 'free'}
              suggestions={alternatives}
              planActive={planActive}
              disabled={generate.isPending}
              onPick={(suggestion) => {
                setCurrentReason(suggestion.reason);
                handleSuggestion(suggestion);
              }}
            />
          ) : null}
          {tab === 'build' ? (
            <BuildTab
              type={type}
              onTypeChange={setType}
              customGoal={customGoal}
              onCustomGoalChange={setCustomGoal}
              level={level}
              onLevelChange={setLevel}
              duration={duration}
              onDurationChange={setDuration}
              generating={generate.isPending}
              onGenerate={() => {
                setCurrentReason(null);
                handleGenerate();
              }}
            />
          ) : null}
          {tab === 'mine' ? (
            <MyWorkoutsTab
              saved={mine.data ?? []}
              recent={saved}
              basePace={recentPaceSPerKm}
              onOpenSaved={(entry) => setCustom({ source: 'saved', id: entry.id })}
              onOpenRecent={(workout) =>
                openSheet({ id: workout.id, plan: workout.plan }, { recent: true })
              }
              onDeleteRecent={confirmDeleteGenerated}
            />
          ) : null}
          {tab === 'body' && body ? body : null}
        </Animated.View>
      </View>
    </ScrollView>
  );
}

/** "Ritmo de referência 5'30" /km · poupando o joelho esquerdo · …" (shown on the sheet). */
function workoutContext(
  recentPaceSPerKm: number | null,
  pains: readonly PainEntry[],
  discomfort: boolean,
): string {
  return [
    recentPaceSPerKm
      ? `Ritmo de referência ${formatPace(recentPaceSPerKm)}`
      : 'Ritmos por esforço percebido',
    pains.length > 0
      ? `poupando ${formatList(pains.map((p) => formatRegion(p.region, p.side)))}`
      : null,
    discomfort ? 'desconforto no último treino, carga menor' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Type of the plan session the highlight shows (today's or the next), if any. */
function planSessionType(saved: SavedPlan | null | undefined): RunWorkoutType | null {
  if (!saved) return null;
  const state = planToday(
    saved.plan,
    dayOffset(saved.startDate, new Date()),
    new Set(saved.completed),
  );
  return state.kind === 'today' || state.kind === 'next' ? state.session.type : null;
}
