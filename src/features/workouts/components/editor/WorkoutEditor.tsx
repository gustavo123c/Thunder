import Ionicons from '@expo/vector-icons/Ionicons';
import { randomUUID } from 'expo-crypto';
import { type ReactNode, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { haptic } from '@/components/ui/PressableScale';
import { TextField } from '@/components/ui/TextField';
import { Label } from '@/components/ui/Typography';
import {
  addNode,
  canMove,
  defaultRepeat,
  defaultStep,
  duplicateNode,
  findStep,
  moveNode,
  removeNode,
  setRepeatCount,
  updateStep,
} from '@/domain/training/workout-edits';
import {
  DEFAULT_BASE_PACE,
  estimateWorkout,
  isRepeat,
  type RepeatBlock,
  STEP_NAMES,
  validateWorkout,
  type Workout,
  WORKOUT_LIMITS,
  WORKOUT_TEMPLATES,
  workoutFromTemplate,
  type WorkoutIssue,
  type WorkoutStep,
} from '@/domain/training/workout-model';
import { formatStepGoal, formatStepTarget, formatWorkoutEstimate } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { useWorkoutDraftStore } from '../../store/workout-draft.store';
import { ISSUE_COPY, TEMPLATE_COPY } from '../../workout-copy';
import { InfoSheet } from '../InfoSheet';
import { Chip } from './Chip';
import { StepEditor } from './StepEditor';
import { Divider } from '@/components/ui/Divider';

const newId = () => randomUUID();

type WorkoutEditorProps = {
  /** Identifies what is being edited, to bring back an unsaved draft. */
  draftKey: string;
  initial: Workout;
  /** Recent average pace (s/km) for the estimates; null → a typical easy pace. */
  basePace: number | null;
  /** Offer the ready-made templates (new workouts). */
  showTemplates?: boolean;
  /** Short context line, e.g. that an edited plan workout no longer follows pains. */
  note?: string;
  saveLabel?: string;
  onSave: (workout: Workout) => void;
  /** Extra links under the save button (favorite, duplicate, delete…). */
  footer?: ReactNode;
};

type Sheet = { kind: 'step'; id: string } | { kind: 'block'; id: string } | null;

/** Builds a workout step by step: warm-up, runs, intervals, recoveries and repeat blocks. */
export function WorkoutEditor({
  draftKey,
  initial,
  basePace,
  showTemplates = false,
  note,
  saveLabel = 'Salvar treino',
  onSave,
  footer,
}: WorkoutEditorProps) {
  const theme = useThemeColors();
  const draft = useWorkoutDraftStore((s) => s.draft);
  const saveDraft = useWorkoutDraftStore((s) => s.save);
  const clearDraft = useWorkoutDraftStore((s) => s.clear);
  const restored = draft?.key === draftKey ? draft.workout : null;
  const [workout, setWorkout] = useState<Workout>(restored ?? initial);
  const [fromDraft, setFromDraft] = useState(restored !== null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [showIssues, setShowIssues] = useState(false);

  const estimate = useMemo(
    () => estimateWorkout(workout, basePace ?? DEFAULT_BASE_PACE),
    [workout, basePace],
  );
  const issues = useMemo(() => validateWorkout(workout), [workout]);

  function change(next: Workout) {
    setWorkout(next);
    saveDraft(draftKey, next);
  }

  function discardDraft() {
    clearDraft();
    setWorkout(initial);
    setFromDraft(false);
  }

  function applyTemplate(template: (typeof WORKOUT_TEMPLATES)[number]) {
    change({ ...workoutFromTemplate(template, newId), id: workout.id });
  }

  function addStep() {
    const step = defaultStep('run', newId);
    change(addNode(workout, step));
    setSheet({ kind: 'step', id: step.id });
  }

  function addRepeat() {
    const block = defaultRepeat(newId);
    change(addNode(workout, block));
    haptic('selection');
  }

  function save() {
    if (issues.length > 0) {
      setShowIssues(true);
      haptic('medium');
      return;
    }
    clearDraft();
    haptic('success');
    onSave({ ...workout, title: workout.title.trim() });
  }

  const issuesFor = (id: string) =>
    showIssues ? issues.filter((i) => i.nodeId === id).map((i) => ISSUE_COPY[i.code]) : [];
  const general = issues.filter((i) => !i.nodeId);
  const sheetStep = sheet?.kind === 'step' ? findStep(workout, sheet.id) : null;
  const sheetBlock =
    sheet?.kind === 'block'
      ? (workout.nodes.find((n) => n.id === sheet.id && isRepeat(n)) as RepeatBlock | undefined)
      : undefined;

  return (
    <>
      <ScrollView
        className="flex-1 bg-ink-900"
        contentContainerClassName="gap-7 px-6 pb-16 pt-4"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {fromDraft ? (
          <View className="flex-row items-center gap-3">
            <Ionicons name="time-outline" size={16} color={theme.ink[400]} />
            <Text className="flex-1 text-[13px] text-ink-400">
              Rascunho recuperado de uma edição anterior.
            </Text>
            <Pressable accessibilityRole="button" onPress={discardDraft} hitSlop={8}>
              <Text className="text-[13px] font-semibold text-accent">Descartar</Text>
            </Pressable>
          </View>
        ) : null}

        <TextField
          label="Nome do treino"
          testID="workout-title"
          value={workout.title}
          onChangeText={(title) => change({ ...workout, title })}
          maxLength={WORKOUT_LIMITS.title.max}
          returnKeyType="done"
          error={
            showIssues && issues.some((i) => i.code === 'no_title') ? ISSUE_COPY.no_title : null
          }
        />

        <View className="gap-1">
          <Label>Estimativa</Label>
          <Text
            testID="workout-estimate"
            accessibilityLiveRegion="polite"
            className="font-mono text-[24px] tracking-[-0.5px] text-ink-50"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {formatWorkoutEstimate(estimate)}
          </Text>
          <Text className="text-[13px] text-ink-400">
            {basePace ? 'Pelo seu ritmo recente.' : 'Por um ritmo leve típico.'}
          </Text>
        </View>

        {showTemplates ? (
          <View className="gap-2.5">
            <Label>Começar de um modelo</Label>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2"
            >
              {WORKOUT_TEMPLATES.map((template) => (
                <Chip
                  key={template}
                  role="button"
                  label={TEMPLATE_COPY[template].label}
                  accessibilityLabel={`Modelo ${TEMPLATE_COPY[template].label}: ${TEMPLATE_COPY[template].hint}`}
                  testID={`template-${template}`}
                  onPress={() => applyTemplate(template)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {note ? <Text className="text-[13px] leading-5 text-ink-400">{note}</Text> : null}

        <View className="gap-2">
          <Label>Etapas</Label>
          <View>
            <Divider edge="top" />
            {workout.nodes.map((node) =>
              isRepeat(node) ? (
                <RepeatRow
                  key={node.id}
                  block={node}
                  errors={issuesFor(node.id)}
                  stepErrors={issuesFor}
                  onOpen={() => setSheet({ kind: 'block', id: node.id })}
                  onOpenStep={(id) => setSheet({ kind: 'step', id })}
                  onCount={(count) => change(setRepeatCount(workout, node.id, count))}
                />
              ) : (
                <StepRow
                  key={node.id}
                  step={node}
                  errors={issuesFor(node.id)}
                  onPress={() => setSheet({ kind: 'step', id: node.id })}
                />
              ),
            )}
          </View>
          {workout.nodes.length === 0 ? (
            <Text className="py-2 text-[15px] text-ink-400">
              Nenhuma etapa ainda. Comece por um modelo ou adicione uma etapa.
            </Text>
          ) : null}
          <View className="flex-row gap-6 pt-2">
            <AddLink label="Etapa" onPress={addStep} testID="add-step" />
            <AddLink label="Repetição" onPress={addRepeat} testID="add-repeat" />
          </View>
        </View>

        <View className="gap-3">
          {showIssues && issues.length > 0 ? (
            <View accessibilityLiveRegion="polite" testID="workout-issues" className="gap-1">
              {(general.length > 0 ? general : issues.slice(0, 1)).map((issue: WorkoutIssue) => (
                <Text key={`${issue.code}-${issue.nodeId ?? ''}`} className="text-sm text-danger">
                  {ISSUE_COPY[issue.code]}
                </Text>
              ))}
            </View>
          ) : null}
          <Button label={saveLabel} onPress={save} testID="workout-save" />
          {footer}
        </View>
      </ScrollView>

      <InfoSheet
        visible={sheetStep !== null}
        title={sheetStep ? STEP_NAMES[sheetStep.kind] : ''}
        onClose={() => setSheet(null)}
      >
        {sheetStep ? (
          <View className="gap-6">
            <StepEditor
              step={sheetStep}
              errors={issues
                .filter((i) => i.nodeId === sheetStep.id)
                .map((i) => ISSUE_COPY[i.code])}
              onChange={(patch) => change(updateStep(workout, sheetStep.id, patch))}
            />
            <NodeActions
              moves={canMove(workout, sheetStep.id)}
              onMove={(delta) => change(moveNode(workout, sheetStep.id, delta))}
              onDuplicate={() => change(duplicateNode(workout, sheetStep.id, newId))}
              onRemove={() => {
                setSheet(null);
                change(removeNode(workout, sheetStep.id));
              }}
              removeLabel="Remover etapa"
            />
          </View>
        ) : null}
      </InfoSheet>

      <InfoSheet
        visible={sheetBlock !== undefined}
        title="Bloco de repetição"
        onClose={() => setSheet(null)}
      >
        {sheetBlock ? (
          <View className="gap-6">
            <CountStepper
              value={sheetBlock.count}
              onChange={(count) => change(setRepeatCount(workout, sheetBlock.id, count))}
            />
            <Pressable
              accessibilityRole="button"
              testID="add-step-to-block"
              onPress={() => {
                const step = defaultStep('run', newId);
                change(addNode(workout, step, sheetBlock.id));
                setSheet({ kind: 'step', id: step.id });
              }}
              className="min-h-[44px] flex-row items-center gap-2 active:opacity-60"
            >
              <Ionicons name="add" size={18} color={theme.accent} />
              <Text className="text-[15px] font-semibold text-accent">
                Adicionar etapa ao bloco
              </Text>
            </Pressable>
            <NodeActions
              moves={canMove(workout, sheetBlock.id)}
              onMove={(delta) => change(moveNode(workout, sheetBlock.id, delta))}
              onDuplicate={() => change(duplicateNode(workout, sheetBlock.id, newId))}
              onRemove={() => {
                setSheet(null);
                change(removeNode(workout, sheetBlock.id));
              }}
              removeLabel="Remover bloco"
            />
          </View>
        ) : null}
      </InfoSheet>
    </>
  );
}

/** Color strip per kind: the orange is kept for the hard parts. */
function KindBar({ step }: { step: WorkoutStep }) {
  const theme = useThemeColors();
  const color =
    step.kind === 'interval'
      ? colors.brand
      : step.kind === 'run'
        ? theme.ink[100]
        : step.kind === 'recovery'
          ? theme.ink[400]
          : theme.ink[500];
  return <View className="w-1 self-stretch rounded-full" style={{ backgroundColor: color }} />;
}

function StepRow({
  step,
  errors,
  onPress,
  nested = false,
}: {
  step: WorkoutStep;
  errors: string[];
  onPress: () => void;
  nested?: boolean;
}) {
  const theme = useThemeColors();
  const name = step.label ?? STEP_NAMES[step.kind];
  const detail = [formatStepGoal(step.duration), step.target ? formatStepTarget(step.target) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${detail}`}
      accessibilityHint="Abre a etapa para editar"
      testID={`step-${step.id}`}
      onPress={onPress}
      className={`min-h-[56px] flex-row items-center gap-3 py-3 active:opacity-60 ${
        nested ? '' : ''
      }`}
    >
      <KindBar step={step} />
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold text-ink-50">{name}</Text>
        <Text className="text-[14px] text-ink-400" style={{ fontVariant: ['tabular-nums'] }}>
          {detail}
        </Text>
        {errors.map((error) => (
          <Text key={error} className="text-[13px] text-danger">
            {error}
          </Text>
        ))}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
      <Divider edge="bottom" />
    </Pressable>
  );
}

function RepeatRow({
  block,
  errors,
  stepErrors,
  onOpen,
  onOpenStep,
  onCount,
}: {
  block: RepeatBlock;
  errors: string[];
  stepErrors: (id: string) => string[];
  onOpen: () => void;
  onOpenStep: (id: string) => void;
  onCount: (count: number) => void;
}) {
  const theme = useThemeColors();
  return (
    <View testID={`repeat-${block.id}`} className="py-3">
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Repetir ${block.count} vezes`}
          accessibilityHint="Abre as opções do bloco"
          onPress={onOpen}
          className="min-h-[44px] flex-1 flex-row items-center gap-2 active:opacity-60"
        >
          <Ionicons name="repeat" size={18} color={colors.brand} />
          <Text className="text-[16px] font-semibold text-ink-50">Repetir {block.count}×</Text>
          <Ionicons name="ellipsis-horizontal" size={16} color={theme.ink[400]} />
        </Pressable>
        <CountStepper value={block.count} onChange={onCount} compact />
      </View>
      <View className="ml-2 gap-0 border-l-2 pl-3" style={{ borderColor: colors.brand }}>
        {block.steps.map((step) => (
          <StepRow
            key={step.id}
            step={step}
            nested
            errors={stepErrors(step.id)}
            onPress={() => onOpenStep(step.id)}
          />
        ))}
      </View>
      {errors.map((error) => (
        <Text key={error} className="pt-1 text-[13px] text-danger">
          {error}
        </Text>
      ))}
      <Divider edge="bottom" />
    </View>
  );
}

function CountStepper({
  value,
  onChange,
  compact = false,
}: {
  value: number;
  onChange: (value: number) => void;
  compact?: boolean;
}) {
  const theme = useThemeColors();
  const { min, max } = WORKOUT_LIMITS.repeatCount;
  const button = (delta: -1 | 1, icon: 'remove' | 'add', label: string) => {
    const disabled = delta < 0 ? value <= min : value >= max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          haptic('selection');
          onChange(Math.min(max, Math.max(min, value + delta)));
        }}
        className={`h-11 w-11 items-center justify-center rounded-full bg-ink-700 active:opacity-70 ${
          disabled ? 'opacity-40' : ''
        }`}
      >
        <Ionicons name={icon} size={18} color={theme.ink[50]} />
      </Pressable>
    );
  };
  return (
    <View className={`flex-row items-center ${compact ? 'gap-2' : 'gap-4'}`}>
      {button(-1, 'remove', 'Uma repetição a menos')}
      {compact ? null : (
        <Text
          className="min-w-[56px] text-center font-mono text-[28px] text-ink-50"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {value}×
        </Text>
      )}
      {button(1, 'add', 'Uma repetição a mais')}
    </View>
  );
}

function NodeActions({
  moves,
  onMove,
  onDuplicate,
  onRemove,
  removeLabel,
}: {
  moves: { up: boolean; down: boolean };
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <View className="flex-row flex-wrap gap-x-6 gap-y-2 pt-4">
      <Divider edge="top" />
      {moves.up ? <ActionLink label="Subir" icon="arrow-up" onPress={() => onMove(-1)} /> : null}
      {moves.down ? (
        <ActionLink label="Descer" icon="arrow-down" onPress={() => onMove(1)} />
      ) : null}
      <ActionLink label="Duplicar" icon="copy-outline" onPress={onDuplicate} />
      <ActionLink label={removeLabel} icon="trash-outline" onPress={onRemove} danger />
    </View>
  );
}

function ActionLink({
  label,
  icon,
  onPress,
  danger = false,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  danger?: boolean;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="min-h-[44px] flex-row items-center gap-1.5 active:opacity-60"
    >
      <Ionicons name={icon} size={16} color={danger ? colors.danger : theme.accent} />
      <Text className={`text-[15px] font-semibold ${danger ? 'text-danger' : 'text-accent'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

function AddLink({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Adicionar ${label.toLowerCase()}`}
      testID={testID}
      onPress={onPress}
      className="min-h-[44px] flex-row items-center gap-1.5 active:opacity-60"
    >
      <Ionicons name="add-circle-outline" size={20} color={theme.accent} />
      <Text className="text-[15px] font-semibold text-accent">{label}</Text>
    </Pressable>
  );
}
