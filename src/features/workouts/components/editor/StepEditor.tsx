import { Text, View } from 'react-native';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Label } from '@/components/ui/Typography';
import {
  STEP_KINDS,
  STEP_NAMES,
  type StepTarget,
  type WorkoutStep,
} from '@/domain/training/workout-model';

import { STEP_KIND_HINT } from '../../workout-copy';
import { Chip } from './Chip';
import { NumberField } from './NumberField';

const DURATION_TYPES = [
  { value: 'time', label: 'Tempo' },
  { value: 'distance', label: 'Distância' },
] as const;

const TARGET_TYPES = [
  { value: 'none', label: 'Livre' },
  { value: 'effort', label: 'Esforço' },
  { value: 'pace', label: 'Ritmo' },
] as const;

const TIME_PRESETS = [60, 120, 300, 600, 1200, 1800] as const;
const DISTANCE_PRESETS = [200, 400, 800, 1000, 3000, 5000] as const;
const EFFORT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** What each effort level feels like (same scale as the generated workouts). */
function effortHint(level: number): string {
  if (level <= 3) return 'Muito leve: conversa fácil';
  if (level <= 5) return 'Leve a moderado: dá para conversar';
  if (level <= 7) return 'Confortavelmente forte: frases curtas';
  return 'Forte: difícil falar';
}

const presetLabel = (type: 'time' | 'distance', value: number) =>
  type === 'time' ? `${value / 60} min` : value >= 1000 ? `${value / 1000} km` : `${value} m`;

type StepEditorProps = {
  step: WorkoutStep;
  onChange: (patch: Partial<Omit<WorkoutStep, 'id'>>) => void;
  /** Problems with this step, already worded. */
  errors: string[];
};

/** Kind, duration (time or distance) and an optional target for one step. */
export function StepEditor({ step, onChange, errors }: StepEditorProps) {
  const { duration } = step;
  const target = step.target ?? null;
  const targetType = target?.type ?? 'none';

  function setTargetType(type: 'none' | 'effort' | 'pace') {
    if (type === 'none') onChange({ target: null });
    else if (type === 'effort') onChange({ target: { type: 'effort', level: 5 } });
    else onChange({ target: { type: 'pace', secPerKm: 360 } });
  }

  function setPace(minutes: number, seconds: number) {
    onChange({ target: { type: 'pace', secPerKm: minutes * 60 + seconds } satisfies StepTarget });
  }

  return (
    <View className="gap-6" testID="step-editor">
      <View className="gap-2.5">
        <Label>Tipo</Label>
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
          {STEP_KINDS.map((kind) => (
            <Chip
              key={kind}
              label={STEP_NAMES[kind]}
              selected={step.kind === kind}
              onPress={() => onChange({ kind })}
              testID={`step-kind-${kind}`}
            />
          ))}
        </View>
        <Text className="text-[13px] text-ink-400">{STEP_KIND_HINT[step.kind]}</Text>
      </View>

      <View className="gap-3">
        <Label>Duração</Label>
        <SegmentedControl
          accessibilityLabel="Terminar a etapa por"
          options={DURATION_TYPES}
          value={duration.type}
          onChange={(type) =>
            onChange({
              duration:
                type === 'time' ? { type, seconds: 300 } : { type: 'distance', meters: 1000 },
            })
          }
        />
        {duration.type === 'time' ? (
          <View className="flex-row gap-3">
            <NumberField
              key={`${step.id}-min`}
              label="Minutos"
              suffix="min"
              testID="step-minutes"
              maxLength={3}
              value={Math.floor(duration.seconds / 60)}
              onChange={(min) =>
                onChange({
                  duration: { type: 'time', seconds: min * 60 + (duration.seconds % 60) },
                })
              }
            />
            <NumberField
              key={`${step.id}-sec`}
              label="Segundos"
              suffix="s"
              testID="step-seconds"
              maxLength={2}
              value={duration.seconds % 60}
              onChange={(sec) =>
                onChange({
                  duration: {
                    type: 'time',
                    seconds: Math.floor(duration.seconds / 60) * 60 + Math.min(59, sec),
                  },
                })
              }
            />
          </View>
        ) : (
          <NumberField
            key={`${step.id}-m`}
            label="Metros"
            suffix="m"
            testID="step-meters"
            value={duration.meters}
            onChange={(meters) => onChange({ duration: { type: 'distance', meters } })}
          />
        )}
        <View className="flex-row flex-wrap gap-2">
          {(duration.type === 'time' ? TIME_PRESETS : DISTANCE_PRESETS).map((value) => {
            const selected =
              duration.type === 'time' ? duration.seconds === value : duration.meters === value;
            return (
              <Chip
                key={value}
                label={presetLabel(duration.type, value)}
                selected={selected}
                onPress={() =>
                  onChange({
                    duration:
                      duration.type === 'time'
                        ? { type: 'time', seconds: value }
                        : { type: 'distance', meters: value },
                  })
                }
              />
            );
          })}
        </View>
      </View>

      <View className="gap-3">
        <Label>Intensidade (opcional)</Label>
        <SegmentedControl
          accessibilityLabel="Intensidade"
          options={TARGET_TYPES}
          value={targetType}
          onChange={setTargetType}
        />
        {target?.type === 'effort' ? (
          <View className="gap-2">
            <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-1.5">
              {EFFORT_LEVELS.map((level) => (
                <Chip
                  key={level}
                  label={String(level)}
                  accessibilityLabel={`Esforço ${level} de 10`}
                  selected={target.level === level}
                  onPress={() => onChange({ target: { type: 'effort', level } })}
                />
              ))}
            </View>
            <Text className="text-[13px] text-ink-400">{effortHint(target.level)}</Text>
          </View>
        ) : null}
        {target?.type === 'pace' ? (
          <View className="flex-row gap-3">
            <NumberField
              key={`${step.id}-pace-min`}
              label="Ritmo (min/km)"
              suffix="min"
              testID="pace-minutes"
              maxLength={2}
              value={Math.floor(target.secPerKm / 60)}
              onChange={(min) => setPace(min, target.secPerKm % 60)}
            />
            <NumberField
              key={`${step.id}-pace-sec`}
              label="e segundos"
              suffix="s"
              testID="pace-seconds"
              maxLength={2}
              value={target.secPerKm % 60}
              onChange={(sec) => setPace(Math.floor(target.secPerKm / 60), Math.min(59, sec))}
            />
          </View>
        ) : null}
      </View>

      {errors.map((error) => (
        <Text key={error} accessibilityLiveRegion="polite" className="text-sm text-danger">
          {error}
        </Text>
      ))}
    </View>
  );
}
