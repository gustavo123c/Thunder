import type Ionicons from '@expo/vector-icons/Ionicons';

import {
  RUN_WORKOUT_TYPES,
  type RunWorkoutType,
  type TrainingLevel,
  WORKOUT_DURATIONS,
  type WorkoutDuration,
} from '@/domain/training/workout-generator';

export type IconName = keyof typeof Ionicons.glyphMap;
export type SessionChoice = RunWorkoutType | 'custom';

/** Name, one-line hint and icon of each session the runner can build. */
export const SESSIONS: Record<SessionChoice, { label: string; hint: string; icon: IconName }> = {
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

export const SESSION_CHOICES: readonly SessionChoice[] = [...RUN_WORKOUT_TYPES, 'custom'];

export const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Iniciante' },
  { value: 'intermediate', label: 'Intermediário' },
  { value: 'advanced', label: 'Avançado' },
] as const satisfies readonly { value: TrainingLevel; label: string }[];

export const DURATION_OPTIONS = WORKOUT_DURATIONS.filter((d) => d <= 90).map((d) => ({
  value: d,
  label: `${d} min`,
}));

/** A long run needs time; shorter options become an easy run in the generator. */
export const LONG_RUN_MIN: WorkoutDuration = 60;

export const FEEDBACK_LABEL = {
  helped: 'ajudou muito',
  neutral: 'neutro',
  discomfort: 'ainda com desconforto',
} as const;
