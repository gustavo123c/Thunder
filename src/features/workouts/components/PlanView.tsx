import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Reveal } from '@/components/ui/Reveal';
import { Skeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { LaneProgress } from '@/components/ui/Lanes';
import { TextField } from '@/components/ui/TextField';
import {
  addSession,
  duplicateSession,
  findSession,
  isPlanChanged,
  moveSession,
  removeSession,
  reorderWeek,
  updateSession,
} from '@/domain/training/plan-edits';
import {
  dayOffset,
  type PlanSession,
  type PlanWeekKind,
  planWeekAt,
  sessionDate,
  type TrainingPlan,
} from '@/domain/training/training-plan';
import type { RunWorkoutType } from '@/domain/training/workout-generator';
import { type Workout, WORKOUT_LIMITS } from '@/domain/training/workout-model';
import { planToday } from '@/domain/training/plan-today';
import { formatPlanDay, formatTrainingTime } from '@/lib/format';
import { duration as motionDuration } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

import { setCompletedSessions } from '../api/plans.api';
import { sessionMinutes, sessionTitle } from '../plan-session';
import { useActivatePlan, useDeletePlan, useEditPlan, usePlanById } from '../hooks/usePlan';
import { PLAN_EDIT_HINT_TIMES, usePlanEditHintStore } from '../store/plan-edit-hint.store';
import { DraggableList, ROW_HEIGHT } from './plan/DraggableList';
import { AddSessionSheet, SessionSheet } from './plan/SessionSheets';
import { SessionGuideSheet } from './SessionGuideSheet';
import { Divider } from '@/components/ui/Divider';

const WEEK_KIND: Record<PlanWeekKind, string> = {
  build: '',
  recovery: ' · semana leve',
  taper: ' · polimento para a prova',
};

type PlanViewProps = {
  userId: string;
  /** Plan to show; the active one when absent. */
  planId?: string;
  /** Goal title, shown for plans saved before plans had names. */
  goalTitle: string | null;
  /** Recent average pace (s/km), for the length of sessions with written steps. */
  basePace?: number | null;
};

/**
 * The whole plan, week by week: the current week open, the others collapsed to one line, and the
 * session to do next marked. Tap a session to read about it or mark it done; in edit mode sessions
 * can be dragged, moved to another day, duplicated, removed, added or rewritten step by step.
 */
export function PlanView({ userId, planId, goalTitle, basePace = null }: PlanViewProps) {
  const theme = useThemeColors();
  const queryClient = useQueryClient();
  const plan = usePlanById(userId, planId);
  const edit = useEditPlan(userId);
  const remove = useDeletePlan(userId);
  const activate = useActivatePlan(userId);
  const [today] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [guide, setGuide] = useState<{
    key: string;
    type: RunWorkoutType;
    workout: Workout | null;
  } | null>(null);
  const [openWeeks, setOpenWeeks] = useState<ReadonlySet<number> | null>(null);
  const hintSeen = usePlanEditHintStore((s) => s.seen);
  const markHintSeen = usePlanEditHintStore((s) => s.markSeen);
  const [showEditHint, setShowEditHint] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<number | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  if (plan.isPending) {
    return (
      <View className="flex-1 gap-4 bg-ink-900 px-6 pt-6">
        <Skeleton width="60%" height={26} radius={8} />
        <Skeleton width="45%" height={12} radius={6} />
        <Skeleton height={4} radius={2} />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={44} radius={10} />
        ))}
      </View>
    );
  }

  const saved = plan.data;
  if (!saved) {
    return (
      <View className="flex-1 justify-center gap-4 px-6">
        <Text className="text-center text-[15px] text-ink-400">
          {planId ? 'Este plano não existe mais.' : 'Você ainda não tem um plano.'}
        </Text>
        <Button label="Criar um plano" onPress={() => router.replace('/plans')} />
      </View>
    );
  }

  const current = saved;
  const name = current.name ?? current.plan.name ?? goalTitle ?? 'Seu plano';
  const offset = dayOffset(current.startDate, today);
  const currentWeek = planWeekAt(offset);
  const allKeys = new Set(current.plan.weeks.flatMap((w) => w.sessions.map((s) => s.key)));
  const total = allKeys.size;
  const done = new Set(current.completed.filter((k) => allKeys.has(k)));
  const changed = isPlanChanged(current.plan, current.original);
  const selectedSession = selected ? findSession(current.plan, selected) : null;
  const totalWeeks = current.plan.weeks.length;
  // The current week starts open; the others show a one-line summary until tapped.
  const visibleWeek = Math.min(Math.max(currentWeek, 1), totalWeeks);
  const openWeeksNow = openWeeks ?? new Set([visibleWeek]);
  const todayState = planToday(current.plan, offset, done);
  const highlight =
    todayState.kind === 'today'
      ? { key: todayState.session.key, label: 'Hoje' }
      : todayState.kind === 'next'
        ? { key: todayState.session.key, label: 'Próximo' }
        : todayState.kind === 'rest'
          ? { key: todayState.next.key, label: 'Próximo' }
          : null;

  function toggleWeek(week: number) {
    const next = new Set(openWeeksNow);
    if (next.has(week)) next.delete(week);
    else next.add(week);
    setOpenWeeks(next);
  }

  function openSession(session: PlanSession) {
    setGuide({ key: session.key, type: session.type, workout: session.workout ?? null });
  }

  function startEditing() {
    setShowEditHint(hintSeen < PLAN_EDIT_HINT_TIMES);
    markHintSeen();
    setEditing(true);
  }

  function save(next: TrainingPlan) {
    edit(current.id, { plan: next });
  }

  async function toggle(key: string) {
    if (saving) return;
    setSaving(true);
    const next = done.has(key)
      ? current.completed.filter((k) => k !== key)
      : [...current.completed, key];
    try {
      await setCompletedSessions(current.id, next);
      await queryClient.invalidateQueries({ queryKey: ['plan', userId] });
    } catch {
      Alert.alert('Não foi possível salvar', 'Verifique sua conexão e tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  function finishEditing() {
    commitName();
    setEditing(false);
  }

  function commitName() {
    if (nameDraft === null) return;
    const trimmed = nameDraft.trim();
    setNameDraft(null);
    if (trimmed.length === 0 || trimmed === name) return;
    edit(current.id, { name: trimmed.slice(0, WORKOUT_LIMITS.title.max) });
  }

  function confirmRemoveSession(session: PlanSession) {
    Alert.alert(
      'Remover este treino do plano?',
      `${sessionTitle(session)}, ${formatPlanDay(sessionDate(current.startDate, session.dayOffset))}.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: () => {
            setSelected(null);
            save(removeSession(current.plan, session.key));
            showToast('Treino removido do plano');
          },
        },
      ],
    );
  }

  function confirmRestore() {
    if (!current.original) return;
    const original = current.original;
    Alert.alert(
      'Restaurar o plano original?',
      'As mudanças feitas nas sessões serão desfeitas. Os treinos já feitos continuam marcados.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: () => {
            save({ ...original, name: current.plan.name });
            showToast('Plano original restaurado');
          },
        },
      ],
    );
  }

  function confirmDelete() {
    Alert.alert('Excluir este plano?', 'Os treinos já feitos continuam no Histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () =>
          remove.mutate(current.id, {
            onSuccess: () => {
              showToast('Plano excluído');
              router.back();
            },
            onError: () =>
              Alert.alert('Não foi possível excluir', 'Verifique sua conexão e tente de novo.'),
          }),
      },
    ]);
  }

  function makeActive() {
    activate.mutate(current.id, {
      onSuccess: () => showToast('Este é o seu plano agora'),
      onError: () =>
        Alert.alert('Não foi possível ativar', 'Verifique sua conexão e tente de novo.'),
    });
  }

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
      scrollEnabled={!dragging}
      keyboardShouldPersistTaps="handled"
    >
      {/* While editing, "Concluir" lives in the screen header and the name field is full width. */}
      <Stack.Screen
        options={{
          headerRight: editing
            ? () => (
                <Pressable
                  accessibilityRole="button"
                  testID="plan-edit-toggle"
                  hitSlop={8}
                  onPress={finishEditing}
                  className="min-h-[44px] justify-center active:opacity-60"
                >
                  <Text className="text-[17px] font-semibold text-accent">Concluir</Text>
                </Pressable>
              )
            : undefined,
        }}
      />
      <View className="gap-3">
        {editing ? (
          <TextField
            label="Nome do plano"
            value={nameDraft ?? name}
            onChangeText={setNameDraft}
            onBlur={commitName}
            onSubmitEditing={commitName}
            maxLength={WORKOUT_LIMITS.title.max}
            returnKeyType="done"
          />
        ) : (
          <View className="flex-row items-center gap-4">
            <Text
              accessibilityRole="header"
              className="flex-1 font-display text-[26px] leading-[31px] tracking-[-0.5px] text-ink-50"
            >
              {name}
            </Text>
            <Pressable
              accessibilityRole="button"
              testID="plan-edit-toggle"
              hitSlop={8}
              onPress={startEditing}
              className="min-h-[44px] justify-center active:opacity-60"
            >
              <Text className="text-[15px] font-semibold text-accent">Editar</Text>
            </Pressable>
          </View>
        )}
        <Text className="text-sm text-ink-400">
          {current.plan.weeks.length} semanas · {done.size} de {total} treinos feitos
        </Text>
        <LaneProgress value={total ? done.size / total : 0} label="Progresso do plano" />
        {current.isActive ? null : (
          <View className="gap-3 pt-1">
            <Text className="text-sm text-ink-400">
              Este plano não está ativo: os treinos dele não aparecem no Início.
            </Text>
            <Button
              label="Usar este plano"
              variant="secondary"
              onPress={makeActive}
              loading={activate.isPending}
            />
          </View>
        )}
        {editing && showEditHint ? (
          <Text testID="plan-edit-hint" numberOfLines={1} className="text-[13px] text-ink-400">
            Toque num treino para mudar; arraste a alça para reordenar.
          </Text>
        ) : null}
      </View>

      {current.plan.weeks.map((week, index) => {
        const weekDone = week.sessions.length > 0 && week.sessions.every((s) => done.has(s.key));
        const open = openWeeksNow.has(week.week);
        const isCurrent = week.week === currentWeek;
        return (
          <Reveal key={week.week} index={index}>
            <View className="gap-1">
              <WeekHeader
                week={week.week}
                kindLabel={WEEK_KIND[week.kind]}
                current={isCurrent}
                done={weekDone}
                open={open}
                sessions={week.sessions.length}
                minutes={week.sessions.reduce((sum, s) => sum + sessionMinutes(s, basePace), 0)}
                onPress={() => toggleWeek(week.week)}
              />
              {open ? (
                <Animated.View
                  entering={FadeIn.duration(motionDuration.fast)}
                  exiting={FadeOut.duration(motionDuration.fast)}
                >
                  <View>
                    <Divider edge="top" />
                    <DraggableList
                      items={week.sessions}
                      keyOf={(s) => s.key}
                      enabled={editing}
                      labelOf={(s) =>
                        `${sessionTitle(s)}, ${formatPlanDay(sessionDate(current.startDate, s.dayOffset))}`
                      }
                      onDragging={setDragging}
                      onReorder={(from, to) => save(reorderWeek(current.plan, week.week, from, to))}
                      renderRow={(session) => (
                        <SessionRow
                          session={session}
                          date={sessionDate(current.startDate, session.dayOffset)}
                          done={done.has(session.key)}
                          highlight={highlight?.key === session.key ? highlight.label : null}
                          minutes={sessionMinutes(session, basePace)}
                          editing={editing}
                          onPress={() =>
                            editing ? setSelected(session.key) : openSession(session)
                          }
                          onGuide={() => openSession(session)}
                        />
                      )}
                    />
                    {week.sessions.length === 0 ? (
                      <View className="py-4">
                        <Text className="text-[14px] text-ink-400">Semana sem treinos.</Text>
                        <Divider edge="bottom" />
                      </View>
                    ) : null}
                  </View>
                  {editing ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Adicionar treino à semana ${week.week}`}
                      testID={`add-session-${week.week}`}
                      onPress={() => setAddingTo(week.week)}
                      className="min-h-[44px] flex-row items-center gap-1 self-start active:opacity-60"
                    >
                      <Ionicons name="add" size={16} color={theme.ink[400]} />
                      <Text className="text-[14px] text-ink-400">Adicionar treino</Text>
                    </Pressable>
                  ) : null}
                </Animated.View>
              ) : null}
            </View>
          </Reveal>
        );
      })}

      <View className="gap-4">
        <Text className="text-xs leading-5 text-ink-400">
          Os treinos sem a marca “Editado” são montados no dia, com as dores marcadas no Check-up e
          o seu ritmo recente. Um treino fica feito quando você termina a corrida dele; toque nele
          para entender ou marcar à mão.
        </Text>
        {changed ? (
          <Pressable
            accessibilityRole="button"
            testID="plan-restore"
            onPress={confirmRestore}
            className="min-h-[44px] flex-row items-center gap-1.5 self-start active:opacity-60"
          >
            <Ionicons name="refresh" size={16} color={theme.accent} />
            <Text className="text-[15px] font-semibold text-accent">Restaurar plano original</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/plans')}
          className="min-h-[44px] flex-row items-center gap-1.5 self-start active:opacity-60"
        >
          <Ionicons name="albums-outline" size={16} color={theme.accent} />
          <Text className="text-[15px] font-semibold text-accent">Seus planos</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          testID="plan-delete"
          onPress={confirmDelete}
          className="min-h-[44px] justify-center self-start active:opacity-60"
        >
          <Text className="text-[15px] font-semibold text-danger">Excluir plano</Text>
        </Pressable>
      </View>

      <SessionGuideSheet
        type={guide?.type ?? null}
        workout={guide?.workout ?? null}
        action={
          guide
            ? {
                label: done.has(guide.key) ? 'Desmarcar como feito' : 'Marcar como feito',
                testID: 'session-toggle-done',
                loading: saving,
                onPress: () => {
                  const key = guide.key;
                  setGuide(null);
                  void toggle(key);
                },
              }
            : null
        }
        onClose={() => setGuide(null)}
      />
      <SessionSheet
        session={selectedSession}
        title={
          selectedSession
            ? `${sessionTitle(selectedSession)} · ${formatPlanDay(
                sessionDate(current.startDate, selectedSession.dayOffset),
              )}`
            : ''
        }
        startDate={current.startDate}
        weeks={current.plan.weeks.length}
        onClose={() => setSelected(null)}
        onEditWorkout={() => {
          if (!selectedSession) return;
          setSelected(null);
          router.push({
            pathname: '/workout/edit',
            params: { planId: current.id, session: selectedSession.key },
          });
        }}
        onMove={(day) => {
          if (!selectedSession) return;
          save(moveSession(current.plan, selectedSession.key, day));
          setSelected(null);
          showToast('Treino mudou de dia');
        }}
        onDuplicate={() => {
          if (!selectedSession) return;
          save(duplicateSession(current.plan, selectedSession.key));
          setSelected(null);
          showToast('Treino duplicado');
        }}
        onUseGenerated={() => {
          if (!selectedSession) return;
          save(updateSession(current.plan, selectedSession.key, { workout: undefined }));
          setSelected(null);
          showToast('Este dia volta a ser montado na hora');
        }}
        onRemove={() => selectedSession && confirmRemoveSession(selectedSession)}
      />
      <AddSessionSheet
        week={addingTo}
        startDate={current.startDate}
        fromDay={offset}
        busyDays={
          current.plan.weeks.find((w) => w.week === addingTo)?.sessions.map((s) => s.dayOffset) ??
          []
        }
        onClose={() => setAddingTo(null)}
        onAdd={(session) => {
          save(addSession(current.plan, session));
          setAddingTo(null);
          showToast('Treino adicionado');
        }}
      />
    </ScrollView>
  );
}

function WeekHeader({
  week,
  kindLabel,
  current,
  done,
  open,
  sessions,
  minutes,
  onPress,
}: {
  week: number;
  kindLabel: string;
  current: boolean;
  done: boolean;
  open: boolean;
  sessions: number;
  minutes: number;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  const summary = `${sessions} ${sessions === 1 ? 'treino' : 'treinos'} · ${formatTrainingTime(minutes)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`Semana ${week}${kindLabel}${current ? ', atual' : ''}${done ? ', concluída' : ''}. ${summary}`}
      testID={`week-${week}`}
      onPress={onPress}
      className="min-h-[44px] flex-row items-center gap-2 active:opacity-60"
    >
      <Text
        numberOfLines={1}
        className={`flex-1 font-mono-medium text-[11px] uppercase tracking-[0.8px] ${
          current ? 'text-ink-50' : 'text-ink-400'
        }`}
      >
        {`Semana ${week}${kindLabel}${current ? ' · atual' : ''}`}
        {open ? '' : <Text className="text-ink-400">{` · ${summary}`}</Text>}
      </Text>
      {done ? <Ionicons name="checkmark-circle" size={16} color={theme.accent} /> : null}
      <Ionicons name={open ? 'chevron-up' : 'chevron-forward'} size={15} color={theme.ink[400]} />
    </Pressable>
  );
}

function SessionRow({
  session,
  date,
  done,
  highlight,
  minutes,
  editing,
  onPress,
  onGuide,
}: {
  session: PlanSession;
  date: Date;
  done: boolean;
  /** "Hoje" or "Próximo" for the session to do next. */
  highlight: string | null;
  minutes: number;
  editing: boolean;
  onPress: () => void;
  onGuide: () => void;
}) {
  const theme = useThemeColors();
  const title = sessionTitle(session);
  // Edited by the runner wins over an accepted adjustment.
  const badge = session.edited ? 'Editado' : session.adjusted ? 'Ajustado' : null;
  return (
    <View
      testID={highlight ? 'plan-next-session' : undefined}
      className={`flex-row items-center ${highlight ? 'pl-3' : ''}`}
      style={{ height: ROW_HEIGHT - 1 }}
    >
      {highlight ? (
        <View className="absolute bottom-3 left-0 top-3 w-[3px] rounded-full bg-bolt-500" />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${minutes} minutos${done ? ', feito' : ''}${
          highlight ? `, ${highlight.toLowerCase()}` : ''
        }${badge ? `, ${badge.toLowerCase()}` : ''}`}
        accessibilityHint={
          editing ? 'Abre as opções deste treino' : 'Explica o treino e permite marcar como feito'
        }
        testID={`session-${session.key}`}
        onPress={onPress}
        className="h-full flex-1 flex-row items-center gap-3 active:opacity-60"
      >
        <View className="w-[84px]">
          {highlight ? (
            <Text className="font-mono-medium text-[10px] uppercase tracking-[1px] text-accent">
              {highlight}
            </Text>
          ) : null}
          <Text className="text-[13px] text-ink-400">{formatPlanDay(date)}</Text>
        </View>
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className={`text-[15px] ${done ? 'text-ink-400' : 'text-ink-50'}`}
          >
            {title}
            <Text className="text-ink-400"> · {minutes} min</Text>
          </Text>
          {badge ? (
            <Text
              testID={`${session.edited ? 'edited' : 'adjusted'}-${session.key}`}
              className="font-mono-medium text-[10px] uppercase tracking-[1px] text-ink-400"
            >
              {badge}
            </Text>
          ) : null}
        </View>
        {done && !editing ? (
          <Ionicons
            testID={`done-${session.key}`}
            name="checkmark-circle"
            size={18}
            color={theme.accent}
          />
        ) : null}
      </Pressable>
      {editing ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`O que é ${title}`}
          accessibilityHint="Abre a explicação deste treino"
          testID={`guide-${session.key}`}
          onPress={onGuide}
          className="h-11 w-11 items-center justify-center active:opacity-60"
        >
          <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
        </Pressable>
      )}
    </View>
  );
}
