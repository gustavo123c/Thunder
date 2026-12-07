import type {
  WorkoutIssueCode,
  WorkoutStepKind,
  WorkoutTemplate,
} from '@/domain/training/workout-model';

/** Why a workout can't be saved yet, in plain words. */
export const ISSUE_COPY: Record<WorkoutIssueCode, string> = {
  no_steps: 'Adicione pelo menos uma etapa.',
  no_title: 'Dê um nome ao treino.',
  title_too_long: 'Use um nome com até 60 letras.',
  too_many_steps: 'Use no máximo 30 etapas e blocos.',
  step_too_short: 'Duração muito curta: use pelo menos 10 s ou 50 m.',
  step_too_long: 'Duração longa demais: use até 4 h ou 50 km por etapa.',
  repeat_count: 'Repita de 2 a 30 vezes.',
  repeat_empty: 'O bloco precisa de pelo menos uma etapa.',
  repeat_too_many: 'Use no máximo 6 etapas por bloco.',
  pace_out_of_range: 'Ritmo fora do comum: use entre 2:30 e 15:00 por km.',
  effort_out_of_range: 'Esforço vai de 1 a 10.',
  total_too_long: 'O treino passa de 6 horas no total.',
};

export const TEMPLATE_COPY: Record<WorkoutTemplate, { label: string; hint: string }> = {
  intervals: { label: 'Intervalado', hint: '6× 400 m com recuperação' },
  fartlek: { label: 'Fartlek', hint: '8× 1 min forte, 2 min leve' },
  long: { label: 'Longão', hint: '60 min leve' },
  recovery: { label: 'Regenerativo', hint: '25 min bem leve' },
  tempo: { label: 'Tempo Run', hint: '20 min confortavelmente forte' },
};

/** Short hint under each step kind in the editor. */
export const STEP_KIND_HINT: Record<WorkoutStepKind, string> = {
  warmup: 'Trote leve para preparar o corpo',
  run: 'Corrida contínua',
  interval: 'Trecho forte e curto',
  recovery: 'Trote ou caminhada para recuperar',
  cooldown: 'Trote leve para terminar',
};
