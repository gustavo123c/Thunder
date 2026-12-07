import Ionicons from '@expo/vector-icons/Ionicons';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { Reveal } from '@/components/ui/Reveal';
import { showToast } from '@/components/ui/Toast';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TextField } from '@/components/ui/TextField';
import { Label } from '@/components/ui/Typography';
import { describeRegion, type PainEntry } from '@/domain/health/body-regions';
import type { Recurrence } from '@/domain/health/pain-history';
import { expandWorkout } from '@/domain/run-session/workout-steps';
import { CUSTOM_GOAL_MAX_LENGTH } from '@/domain/training/custom-goal';
import { type GoalSuggestion, suggestionsForGoal } from '@/domain/training/goal-suggestions';
import type { PlanSession } from '@/domain/training/training-plan';
import {
  RUN_WORKOUT_TYPES,
  type RunWorkoutType,
  type TrainingLevel,
  WORKOUT_DURATIONS,
  type WorkoutDuration,
  type WorkoutPlan,
} from '@/domain/training/workout-generator';
import {
  cloneWorkout,
  DEFAULT_BASE_PACE,
  estimateWorkout,
  type Workout,
  workoutFromPlan,
} from '@/domain/training/workout-model';
import type { RunnerGoal } from '@/domain/types/profile';
import { formatPace, formatRunDate, formatWorkoutEstimate } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import { useActiveWorkoutStore } from '../active-workout.store';
import type { SavedWorkout } from '../api/workouts.api';
import { findReturningPain, recentDiscomfortRegions } from '../feedback';
import type { SavedWorkoutEntry } from '../api/saved-workouts.api';
import { useSavedWorkoutActions, useSavedWorkouts } from '../hooks/useSavedWorkouts';
import { useStartCustomWorkout } from '../hooks/useStartCustomWorkout';
import { useDeleteWorkout, useGenerateWorkout, useRecentWorkouts } from '../hooks/useWorkouts';
import { CustomWorkoutView, type WorkoutAction } from './CustomWorkoutView';
import { PlanCard } from './PlanCard';
import { WorkoutPlanView } from './WorkoutPlanView';

type IconName = keyof typeof Ionicons.glyphMap;
type SessionChoice = RunWorkoutType | 'custom';

const SESSIONS: Record<SessionChoice, { label: string; hint: string; icon: IconName }> = {
  intervals: { label: 'Tiros', hint: 'Curtos e fortes, com descanso', icon: 'flash' },
  fartlek: { label: 'Fartlek', hint: 'Alterna forte e leve', icon: 'shuffle' },
  tempo: { label: 'Limiar', hint: 'Confortavelmente forte', icon: 'speedometer' },
  hills: { label: 'Subidas', hint: 'Força e potência', icon: 'trending-up' },
  progressive: { label: 'Progressivo', hint: 'Começa leve, termina forte', icon: 'stats-chart' },
  easy: { label: 'Rodagem', hint: 'Leve e contínuo', icon: 'walk' },
  long: { label: 'Longão', hint: 'Resistência em ritmo lento', icon: 'infinite' },
  recovery: { label: 'Regenerativo', hint: 'Soltar a musculatura', icon: 'leaf' },
  custom: { label: 'Outro', hint: 'Descreva seu objetivo', icon: 'create-outline' },
};

const SESSION_CHOICES: readonly SessionChoice[] = [...RUN_WORKOUT_TYPES, 'custom'];

const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Iniciante' },
  { value: 'intermediate', label: 'Intermediário' },
  { value: 'advanced', label: 'Avançado' },
] as const satisfies readonly { value: TrainingLevel; label: string }[];

const DURATION_OPTIONS = WORKOUT_DURATIONS.filter((d) => d <= 90).map((d) => ({
  value: d,
  label: `${d} min`,
}));

/** A long run needs time; shorter options become an easy run in the generator. */
const LONG_RUN_MIN: WorkoutDuration = 60;

const FEEDBACK_LABEL = {
  helped: 'ajudou muito',
  neutral: 'neutro',
  discomfort: 'ainda com desconforto',
} as const;

function SessionCard({
  type,
  selected,
  onPress,
}: {
  type: SessionChoice;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  const copy = SESSIONS[type];
  return (
    <PressableScale
      haptics="selection"
      scaleTo={0.985}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={copy.label}
      accessibilityHint={copy.hint}
      onPress={onPress}
      className="flex-row items-center gap-3 border-b border-hairline py-3.5 active:opacity-60"
    >
      <View className="flex-1 gap-0.5">
        <Text
          className={`text-base ${selected ? 'font-semibold text-ink-50' : 'text-ink-100'}`}
          numberOfLines={1}
        >
          {copy.label}
        </Text>
        <Text className="text-[13px] text-ink-400" numberOfLines={1}>
          {copy.hint}
        </Text>
      </View>
      {selected ? <Ionicons name="checkmark" size={20} color={theme.accent} /> : null}
    </PressableScale>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2.5">
      <Label>{title}</Label>
      {children}
    </View>
  );
}

function DisclosureRow({
  label,
  icon,
  open,
  onPress,
  className = '',
}: {
  label: string;
  icon: IconName;
  open: boolean;
  onPress: () => void;
  className?: string;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      className={`flex-row items-center gap-3 py-2 active:opacity-60 ${className}`}
    >
      <Ionicons name={icon} size={18} color={theme.ink[400]} />
      <Text className="flex-1 text-[15px] font-medium text-ink-200">{label}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.ink[400]} />
    </Pressable>
  );
}

/** "Essa dor voltou": offers to repeat the last workout generated for it, or adjust. */
function ReturningPainCard({
  recurrence,
  previous,
  onRepeat,
}: {
  recurrence: Recurrence;
  previous: SavedWorkout;
  onRepeat: () => void;
}) {
  const theme = useThemeColors();
  const where = describeRegion(recurrence.region, recurrence.side).toLowerCase();
  return (
    <View className="gap-3 rounded-2xl bg-ink-800 p-4">
      <View className="flex-row items-center gap-2">
        <Ionicons name="repeat" size={16} color={theme.accent} />
        <Text className="font-mono-medium text-[11px] uppercase tracking-[1.5px] text-accent">
          Dor recorrente
        </Text>
      </View>
      <Text className="text-sm leading-5 text-ink-100">
        Essa dor em {where} voltou ({recurrence.count} vezes em 30 dias). Último treino adaptado:{' '}
        <Text className="font-bold text-ink-50">{previous.plan.title}</Text>
        {previous.feedback ? ` — você disse: ${FEEDBACK_LABEL[previous.feedback]}.` : '.'}
      </Text>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            label="Repetir esse treino"
            icon="refresh"
            variant="secondary"
            onPress={onRepeat}
          />
        </View>
      </View>
      <Text className="text-xs text-ink-400">Ou ajuste as opções abaixo e gere um novo.</Text>
    </View>
  );
}

type CurrentWorkout = { id: string; plan: WorkoutPlan; planSessionKey?: string };
/** A workout written step by step: one of "Meus treinos" or a plan session with steps. */
type CustomWorkout =
  { source: 'saved'; id: string } | { source: 'plan'; workout: Workout; planSessionKey: string };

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
  /** Goes back to the body check-up step. */
  onEditPains?: () => void;
  /** Shown above the builder (e.g. the health questionnaire card), never on the workout sheet. */
  header?: ReactNode;
  /** Shows "Seu plano" (the multi-week plan) above the suggestions. */
  showPlan?: boolean;
};

/** Step 2 of the training tab: workout settings → structured workout sheet. */
export function WorkoutBuilder({
  userId,
  defaultLevel,
  pains,
  recentPaceSPerKm,
  goal = null,
  recurring = [],
  onEditPains,
  header = null,
  showPlan = false,
}: WorkoutBuilderProps) {
  const [type, setType] = useState<SessionChoice>('intervals');
  const [customGoal, setCustomGoal] = useState('');
  const [level, setLevel] = useState<TrainingLevel>(defaultLevel);
  const [duration, setDuration] = useState<WorkoutDuration>(30);
  const [current, setCurrent] = useState<CurrentWorkout | null>(null);
  const [custom, setCustom] = useState<CustomWorkout | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const generate = useGenerateWorkout(userId);
  const recent = useRecentWorkouts(userId);
  const remove = useDeleteWorkout(userId);
  const startWorkout = useActiveWorkoutStore((s) => s.start);
  const startCustom = useStartCustomWorkout();
  const mine = useSavedWorkouts(userId);
  const mineActions = useSavedWorkoutActions(userId);

  const saved = useMemo(() => recent.data ?? [], [recent.data]);

  // Regions where a recent workout still left discomfort → the generator goes easier.
  const discomfortRegions = useMemo(() => recentDiscomfortRegions(saved), [saved]);

  // A recurring pain that is open right now and already had a workout adapted for it.
  const returning = useMemo(
    () => findReturningPain(recurring, pains, saved),
    [pains, recurring, saved],
  );

  const suggestions = useMemo(() => (goal ? suggestionsForGoal(goal, level) : []), [goal, level]);

  const customMissing = type === 'custom' && customGoal.trim().length < 3;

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
    const canStart = current.plan.sessionType !== 'rest';
    return (
      <View className="flex-1">
        <ScrollView
          className="flex-1"
          contentContainerClassName={`gap-4 pt-4 ${canStart ? 'pb-28' : 'pb-12'}`}
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row justify-between">
            {canStart ? (
              <Pressable
                accessibilityRole="button"
                testID="save-generated"
                hitSlop={8}
                onPress={() => saveGenerated(current.plan)}
                className="active:opacity-60"
              >
                <Text className="text-[15px] font-semibold text-accent">
                  Salvar em Meus treinos
                </Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Montar outro treino"
              hitSlop={8}
              onPress={() => setCurrent(null)}
              className="active:opacity-60"
            >
              <Text className="text-[15px] font-semibold text-accent">Montar outro treino</Text>
            </Pressable>
          </View>
          <WorkoutPlanView plan={current.plan} withPain={pains.length > 0} />
        </ScrollView>
        {canStart ? (
          // Sticky: the start button stays above the tab bar while the sheet scrolls.
          <View className="absolute bottom-0 left-0 right-0 bg-ink-900 pb-4 pt-3">
            <Button label="Iniciar este treino" icon="play" onPress={() => handleStart(current)} />
          </View>
        ) : null}
      </View>
    );
  }

  const hasSuggestions = suggestions.length > 0;
  const showCustom = !hasSuggestions || customOpen;
  const context = [
    recentPaceSPerKm
      ? `Ritmo de referência ${formatPace(recentPaceSPerKm)}`
      : 'Ritmos por esforço percebido',
    pains.length > 0
      ? `poupando ${pains.map((p) => describeRegion(p.region, p.side).toLowerCase()).join(', ')}`
      : null,
    discomfortRegions.length > 0 ? 'desconforto no último treino, carga menor' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="gap-6 pb-12 pt-6"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {header}
      <View className="gap-1.5">
        <Text accessibilityRole="header" className="font-display text-[22px] text-ink-50">
          {hasSuggestions ? 'Treinos para você' : 'Monte seu treino de corrida'}
        </Text>
        <Text className="text-sm leading-5 text-ink-400">
          {context}
          {onEditPains ? (
            <Text
              accessibilityRole="button"
              onPress={onEditPains}
              className="font-semibold text-accent"
            >
              {'  '}Revisar dores
            </Text>
          ) : null}
        </Text>
      </View>

      {returning ? (
        <ReturningPainCard
          recurrence={returning.recurrence}
          previous={returning.previous}
          onRepeat={() => setCurrent({ id: returning.previous.id, plan: returning.previous.plan })}
        />
      ) : null}

      {showPlan ? (
        <PlanCard
          userId={userId}
          onStartSession={handlePlanSession}
          busy={generate.isPending}
          basePace={recentPaceSPerKm}
        />
      ) : null}

      {hasSuggestions ? (
        <View>
          {showPlan ? <Label>Ou escolha um treino</Label> : null}
          <View className="border-t border-hairline" />
          {suggestions.map((suggestion, index) => (
            <Reveal key={suggestion.type} index={index}>
              <SuggestionCard
                suggestion={suggestion}
                disabled={generate.isPending}
                onPress={() => handleSuggestion(suggestion)}
              />
            </Reveal>
          ))}
          <DisclosureRow
            label="Montar do meu jeito"
            icon="options-outline"
            open={customOpen}
            onPress={() => setCustomOpen((v) => !v)}
            className="mt-2"
          />
        </View>
      ) : null}

      {showCustom ? (
        <View className="gap-6">
          <Section title="Tipo de treino">
            <View accessibilityRole="radiogroup" className="border-t border-hairline">
              {SESSION_CHOICES.map((t) => (
                <SessionCard
                  key={t}
                  type={t}
                  selected={t === type}
                  onPress={() => {
                    setType(t);
                    if (t === 'long' && duration < LONG_RUN_MIN) setDuration(LONG_RUN_MIN);
                  }}
                />
              ))}
            </View>
            {type === 'custom' ? (
              <View className="gap-1.5">
                <TextField
                  label="O que você busca?"
                  value={customGoal}
                  onChangeText={setCustomGoal}
                  placeholder="Ex.: preparação para 10 km em 45 min"
                  maxLength={CUSTOM_GOAL_MAX_LENGTH}
                  returnKeyType="done"
                />
                <Text className="text-xs leading-4 text-ink-400">
                  Entendemos palavras como tiros, fartlek, limiar, subida, longão, regenerativo e
                  metas como “5 km em 25 min”.
                </Text>
              </View>
            ) : null}
          </Section>

          <Section title="Nível">
            <SegmentedControl
              accessibilityLabel="Nível"
              options={LEVEL_OPTIONS}
              value={level}
              onChange={setLevel}
            />
            {level === 'advanced' ? (
              <Text className="text-xs leading-4 text-ink-400">
                Inclui tiros de VO2máx, tempo run e zonas de frequência cardíaca (Z1–Z5).
              </Text>
            ) : null}
          </Section>

          <Section title="Tempo disponível">
            <SegmentedControl
              accessibilityLabel="Tempo disponível"
              options={DURATION_OPTIONS}
              value={duration}
              onChange={setDuration}
            />
            {type === 'long' && duration < 45 ? (
              <Text className="text-xs text-ink-400">
                Com menos de 45 min, o longão vira uma rodagem leve.
              </Text>
            ) : null}
          </Section>

          <Button
            label="Gerar treino"
            icon="flash"
            onPress={() => handleGenerate()}
            loading={generate.isPending}
            disabled={customMissing}
          />
          {customMissing ? (
            <Text className="-mt-4 text-center text-xs text-ink-400">
              Descreva seu objetivo para gerar o treino.
            </Text>
          ) : null}
        </View>
      ) : null}

      <MyWorkouts
        entries={mine.data ?? []}
        basePace={recentPaceSPerKm}
        onOpen={(entry) => setCustom({ source: 'saved', id: entry.id })}
      />

      {saved.length > 0 ? (
        <DisclosureRow
          label={`Treinos gerados · ${saved.length}`}
          icon="document-text-outline"
          open={savedOpen}
          onPress={() => setSavedOpen((v) => !v)}
        />
      ) : null}
      {saved.length > 0 && savedOpen ? (
        <View className="-mt-3 border-t border-hairline">
          {saved.map((workout) => (
            <View
              key={workout.id}
              className="flex-row items-center gap-1 border-b border-hairline py-1.5"
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Abrir treino ${workout.plan.title}`}
                onPress={() => setCurrent({ id: workout.id, plan: workout.plan })}
                className="flex-1 flex-row items-center gap-3 py-2 active:opacity-70"
              >
                <View className="flex-1 gap-0.5">
                  <Text className="font-bold text-ink-50">{workout.plan.title}</Text>
                  <Text className="text-xs text-ink-400">
                    {workout.plan.totalMinutes} min · {formatRunDate(workout.createdAt)}
                    {workout.feedback ? ` · ${FEEDBACK_LABEL[workout.feedback]}` : ''}
                  </Text>
                </View>
              </Pressable>
              <TrashButton
                label={`Apagar treino ${workout.plan.title}`}
                disabled={remove.isPending}
                onPress={() =>
                  Alert.alert('Apagar este treino?', 'Essa ação não pode ser desfeita.', [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Apagar',
                      style: 'destructive',
                      onPress: () =>
                        remove.mutate(workout.id, {
                          onSuccess: () => showToast('Treino apagado'),
                          onError: () =>
                            Alert.alert(
                              'Não foi possível apagar',
                              'Verifique sua conexão e tente de novo.',
                            ),
                        }),
                    },
                  ])
                }
              />
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

/** "Meus treinos": workouts the runner wrote or saved, favorites first. */
function MyWorkouts({
  entries,
  basePace,
  onOpen,
}: {
  entries: readonly SavedWorkoutEntry[];
  basePace: number | null;
  onOpen: (entry: SavedWorkoutEntry) => void;
}) {
  const theme = useThemeColors();
  return (
    <View className="gap-2">
      <View className="flex-row items-baseline justify-between">
        <Label>Meus treinos</Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Criar treino"
          testID="create-workout"
          hitSlop={8}
          onPress={() => router.push('/workout/edit')}
          className="active:opacity-60"
        >
          <Text className="text-sm font-semibold text-accent">Criar treino</Text>
        </Pressable>
      </View>
      {entries.length === 0 ? (
        <Text className="border-y border-hairline py-4 text-sm text-ink-400">
          Monte um treino por etapas ou salve um treino gerado para repetir quando quiser.
        </Text>
      ) : (
        <View className="border-t border-hairline">
          {entries.map((entry) => (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              accessibilityLabel={`${entry.workout.title}${entry.favorite ? ', favorito' : ''}`}
              testID={`my-workout-${entry.id}`}
              onPress={() => onOpen(entry)}
              className="flex-row items-center gap-3 border-b border-hairline py-3.5 active:opacity-60"
            >
              <View className="flex-1 gap-0.5">
                <Text numberOfLines={1} className="text-base font-semibold text-ink-50">
                  {entry.workout.title}
                </Text>
                <Text
                  className="text-[13px] text-ink-400"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {formatWorkoutEstimate(
                    estimateWorkout(entry.workout, basePace ?? DEFAULT_BASE_PACE),
                  )}
                </Text>
              </View>
              {entry.favorite ? <Ionicons name="star" size={16} color={theme.accent} /> : null}
              <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function SuggestionCard({
  suggestion,
  disabled,
  onPress,
}: {
  suggestion: GoalSuggestion;
  disabled: boolean;
  onPress: () => void;
}) {
  const session = SESSIONS[suggestion.type];
  return (
    <PressableScale
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={`${session.label}, ${suggestion.durationMin} minutos. ${suggestion.reason}`}
      accessibilityHint="Gera este treino"
      disabled={disabled}
      onPress={onPress}
      testID={`suggestion-${suggestion.type}`}
      className="flex-row items-center gap-4 border-b border-hairline py-5 active:opacity-60"
    >
      <View className="flex-1 gap-1">
        <View className="flex-row items-baseline gap-2">
          <Text className="text-lg font-semibold text-ink-50">{session.label}</Text>
          <Text
            className="font-mono text-sm text-ink-400"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {suggestion.durationMin} min
          </Text>
        </View>
        <Text className="text-sm leading-5 text-ink-400">{suggestion.reason}</Text>
      </View>
      <ChevronIcon />
    </PressableScale>
  );
}

function TrashButton({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      disabled={disabled}
      onPress={onPress}
      className="h-9 w-9 items-center justify-center rounded-full active:bg-ink-700"
    >
      <Ionicons name="trash-outline" size={18} color={theme.ink[400]} />
    </Pressable>
  );
}

function ChevronIcon() {
  const theme = useThemeColors();
  return <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />;
}
