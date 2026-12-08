import {
  type BodyRegion,
  type BodySide,
  describeRegion,
  REGION_INFO,
} from '@/domain/health/body-regions';
import type { RunStep, StepGoal } from '@/domain/run-session/workout-steps';
import {
  isRepeat,
  STEP_NAMES,
  type StepTarget,
  type Workout,
  type WorkoutEstimate,
  type WorkoutNode,
  type WorkoutStep,
} from '@/domain/training/workout-model';

/**
 * Display formatters. All inputs use SI units (meters, seconds, s/km),
 * matching how values are stored in the database and computed in `domain/`.
 */

const PLACEHOLDER = '--';

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/** 1834 → "30:34"; 3725 → "1:02:05". */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return PLACEHOLDER;

  const seconds = Math.floor(totalSeconds);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

/** Pace in seconds per km → "5:30" (also used to prefill pace inputs). */
export function formatPaceValue(secondsPerKm: number | null | undefined): string {
  if (secondsPerKm == null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) {
    return PLACEHOLDER;
  }

  const rounded = Math.round(secondsPerKm);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${pad2(s)}`;
}

/** Pace in seconds per km → `5'30" /km` (the app's pace style, see `formatPaceTrack`). */
export function formatPace(secondsPerKm: number | null | undefined): string {
  return `${formatPaceTrack(secondsPerKm)} /km`;
}

/** 72.5 → "72,5 kg". */
export function formatWeightKg(kg: number | null | undefined): string {
  if (kg == null || !Number.isFinite(kg)) return PLACEHOLDER;
  const rounded = Math.round(kg * 10) / 10;
  const text = Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
  return `${text.replace('.', ',')} kg`;
}

/** Meters → "5,23 km" (pt-BR decimal separator, two decimals). */
export function formatDistanceKm(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return `${PLACEHOLDER} km`;

  const km = Math.floor(meters / 10) / 100; // truncate: never show more than was run
  return `${km.toFixed(2).replace('.', ',')} km`;
}

const MONTHS_SHORT = [
  'jan.',
  'fev.',
  'mar.',
  'abr.',
  'mai.',
  'jun.',
  'jul.',
  'ago.',
  'set.',
  'out.',
  'nov.',
  'dez.',
];

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Hoje às 09:05", "Ontem às 18:30", "25 de nov. às 07:00", "3 de jan. de 2025". Local time. */
export function formatRunDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return PLACEHOLDER;

  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (isSameDay(date, now)) return `Hoje às ${time}`;
  if (isSameDay(date, yesterday)) return `Ontem às ${time}`;

  const day = `${date.getDate()} de ${MONTHS_SHORT[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear()
    ? `${day} às ${time}`
    : `${day} de ${date.getFullYear()}`;
}

/** Signed pace difference: -15 → "15 s/km mais rápido"; 72 → "1:12 /km mais lento". */
export function formatPaceDelta(deltaSPerKm: number): string {
  const magnitude = Math.round(Math.abs(deltaSPerKm));
  const amount = magnitude >= 60 ? `${formatPaceValue(magnitude)} /km` : `${magnitude} s/km`;
  return `${amount} ${deltaSPerKm < 0 ? 'mais rápido' : 'mais lento'}`;
}

/** Meters → "850 m" below 1 km, otherwise "5,23 km". */
export function formatShortDistance(meters: number): string {
  if (!Number.isFinite(meters)) return PLACEHOLDER;
  return Math.abs(meters) < 1000 ? `${Math.round(meters)} m` : formatDistanceKm(meters);
}

/** Running-watch style pace: 330 → `5'30"`; unknown → `--'--`. */
export function formatPaceTrack(secondsPerKm: number | null | undefined): string {
  if (secondsPerKm == null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return "--'--";
  const rounded = Math.round(secondsPerKm);
  return `${Math.floor(rounded / 60)}'${pad2(rounded % 60)}"`;
}

const MONTHS_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** "Novembro de 2026" (local time). */
export function formatMonthYear(date: Date): string {
  return `${MONTHS_LONG[date.getMonth()]} de ${date.getFullYear()}`;
}

/** 22.94 → "22,9" (pt-BR, fixed decimals); unknown → "--". */
export function formatDecimal(value: number | null | undefined, decimals = 1): string {
  if (value == null || !Number.isFinite(value)) return PLACEHOLDER;
  return value.toFixed(decimals).replace('.', ',');
}

/** Rest between reps: 45 → "45 s", 90 → "1:30", 120 → "2:00". */
export function formatRest(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return PLACEHOLDER;
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}

const WEEKDAYS_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

/** Bib-style stamp: "HOJE · 07:02", "ONTEM · 18:30", "DOM 22 NOV · 06:45", "3 JAN 2025". */
export function formatRunStamp(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return PLACEHOLDER;
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, now)) return `HOJE · ${time}`;
  if (isSameDay(date, yesterday)) return `ONTEM · ${time}`;
  const month = MONTHS_SHORT[date.getMonth()]!.replace('.', '').toUpperCase();
  return date.getFullYear() === now.getFullYear()
    ? `${WEEKDAYS_SHORT[date.getDay()]} ${date.getDate()} ${month} · ${time}`
    : `${date.getDate()} ${month} ${date.getFullYear()}`;
}

/** Signed lap difference in track format: -8 → `−0'08"`, 0 → `±0'00"`. */
export function formatPaceDiffTrack(deltaS: number): string {
  const rounded = Math.round(deltaS);
  const sign = rounded < 0 ? '−' : rounded > 0 ? '+' : '±';
  const abs = Math.abs(rounded);
  return `${sign}${Math.floor(abs / 60)}'${pad2(abs % 60)}"`;
}

// ---------------------------------------------------------------------------
// Spoken text (voice cues during a run). Written for text-to-speech in pt-BR:
// no abbreviations, units spelled out.
// ---------------------------------------------------------------------------

function unit(value: number, singular: string, plural: string): string {
  return `${value} ${value === 1 ? singular : plural}`;
}

/** 1520 → "25 minutos e 20 segundos"; 3900 → "1 hora e 5 minutos". */
export function spokenDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  if (hours > 0) {
    return minutes > 0
      ? `${unit(hours, 'hora', 'horas')} e ${unit(minutes, 'minuto', 'minutos')}`
      : unit(hours, 'hora', 'horas');
  }
  if (minutes === 0) return unit(seconds, 'segundo', 'segundos');
  return seconds > 0
    ? `${unit(minutes, 'minuto', 'minutos')} e ${unit(seconds, 'segundo', 'segundos')}`
    : unit(minutes, 'minuto', 'minutos');
}

/** 320 → "5 minutos e 20 segundos por quilômetro". */
export function spokenPace(secondsPerKm: number): string {
  return `${spokenDuration(secondsPerKm)} por quilômetro`;
}

/** "Tiros de 400 m" → "Tiros de 400 metros", "1 km" → "1 quilômetro". */
export function spokenText(text: string): string {
  // (?!\p{L}): a unit must not be followed by a letter (accented ones included).
  return text
    .replace(/VO2máx/gu, 'VO2 máximo')
    .replace(
      /(\d)\s?km(?!\p{L})/gu,
      (_, d: string) => `${d} ${d === '1' ? 'quilômetro' : 'quilômetros'}`,
    )
    .replace(/(\d)\s?m(?!\p{L})/gu, '$1 metros')
    .replace(/(\d)\s?s(?!\p{L})/gu, '$1 segundos');
}

type SpokenCue =
  | { kind: 'lap'; km: number; lapPaceSPerKm: number; activeTimeS: number }
  | { kind: 'step'; index: number; title: string; minutes: number; last: boolean }
  | { kind: 'workout_done' };

/** The sentence spoken for a voice cue. */
export function spokenCue(cue: SpokenCue): string {
  switch (cue.kind) {
    case 'lap':
      return `${unit(cue.km, 'quilômetro', 'quilômetros')}. Tempo ${spokenDuration(cue.activeTimeS)}. Ritmo ${spokenPace(cue.lapPaceSPerKm)}.`;
    case 'step':
      return `${cue.index === 0 ? '' : 'Agora: '}${spokenText(cue.title)}, ${unit(cue.minutes, 'minuto', 'minutos')}.`;
    case 'workout_done':
      return 'Treino concluído. Finalize quando quiser.';
  }
}

/** "seg, 8 dez." — a day in the training plan. */
export function formatPlanDay(date: Date): string {
  return `${WEEKDAYS_SHORT[date.getDay()]!.toLowerCase()}, ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

/** Compact day for chips: "Ter 9". */
export function formatPlanDayShort(date: Date): string {
  const day = WEEKDAYS_SHORT[date.getDay()]!;
  return `${day.charAt(0)}${day.slice(1).toLowerCase()} ${date.getDate()}`;
}

/** Weekday initials for toggles, Sunday first: "Dom", "Seg"… */
export const WEEKDAY_LABELS = WEEKDAYS_SHORT.map(
  (day) => `${day.charAt(0)}${day.slice(1).toLowerCase()}`,
);

const WEEKDAYS_LONG = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

/** Home date line: "quinta-feira, 4 de dezembro". */
export function formatLongDay(date: Date): string {
  return `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} de ${MONTHS_LONG[date.getMonth()]!.toLowerCase()}`;
}

/** "Bom dia, Ana" / "Boa tarde" (first name only; no name → greeting alone). */
export function formatGreeting(date: Date, fullName: string | null | undefined): string {
  const hour = date.getHours();
  const greeting =
    hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite';
  const first = fullName?.trim().split(/\s+/)[0];
  return first ? `${greeting}, ${first}` : greeting;
}

/** Single-letter weekday for the week strip (Monday first): "S", "T", "Q", "Q", "S", "S", "D". */
export function formatWeekdayInitial(date: Date): string {
  return WEEKDAYS_LONG[date.getDay()]!.charAt(0).toUpperCase();
}

// ---------------------------------------------------------------------------
// Workout steps on the record screen
// ---------------------------------------------------------------------------

/** "Tiro 2 de 6", "Recuperação", "Aquecimento". */
export function formatStepTitle(step: Pick<RunStep, 'name' | 'rep'>): string {
  return step.rep ? `${step.name} ${step.rep.index} de ${step.rep.count}` : step.name;
}

/** A step's goal: "400 m", "1,2 km", "90 s", "2 min", "14 min", "1:30". */
export function formatStepGoal(goal: StepGoal): string {
  if (goal.type === 'distance') {
    return goal.meters >= 1000
      ? `${formatDecimal(goal.meters / 1000, goal.meters % 1000 === 0 ? 0 : 1)} km`
      : `${Math.round(goal.meters)} m`;
  }
  const s = Math.round(goal.seconds);
  if (s < 60) return `${s} s`;
  return s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}

/**
 * A workout in a few characters for the share card: "6× 400 m", "8× 2 min", or the
 * workout's own title when it has no repeats.
 */
export function formatWorkoutLabel(
  steps: readonly RunStep[] | undefined,
  fallback?: string | null,
): string | null {
  const rep = steps?.find((step) => step.kind === 'work' && step.rep);
  if (rep?.rep) return `${rep.rep.count}× ${formatStepGoal(rep.goal)}`;
  const title = fallback?.trim();
  return title ? title : null;
}

/** What is left of the step, as a big live number: "1:45", "230 m", "1,20 km". */
export function formatStepRemaining(remaining: StepGoal): string {
  if (remaining.type === 'distance') {
    const m = Math.max(0, remaining.meters);
    return m >= 1000 ? `${formatDecimal(Math.floor(m / 10) / 100, 2)} km` : `${Math.ceil(m)} m`;
  }
  const s = Math.max(0, Math.ceil(remaining.seconds));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}

/** "Recuperação · 2 min trotando", "Tiro 3 de 6 · 400 m". */
export function formatStepSummary(step: RunStep): string {
  return `${formatStepTitle(step)} · ${formatStepGoal(step.goal)}${step.how ? ` ${step.how}` : ''}`;
}

function spokenGoal(goal: StepGoal): string {
  return goal.type === 'time'
    ? spokenDuration(goal.seconds)
    : spokenText(formatStepGoal(goal).replace(',', ' vírgula '));
}

/** Spoken when a step starts: "Tiro 1 de 6. 400 metros." / "Recuperação. 2 minutos, trotando." */
export function spokenStep(step: RunStep): string {
  const how = step.how ? `, ${step.how}` : '';
  return `${formatStepTitle(step)}. ${spokenGoal(step.goal)}${how}.`;
}

// ---------------------------------------------------------------------------
// Workout editor
// ---------------------------------------------------------------------------

/** A step target: `5'00" /km` or "Esforço 7/10". */
export function formatStepTarget(target: StepTarget): string {
  return target.type === 'pace'
    ? `${formatPaceTrack(target.secPerKm)} /km`
    : `Esforço ${target.level}/10`;
}

/** Live total while building: "≈ 42 min · 7,2 km". */
export function formatWorkoutEstimate(estimate: WorkoutEstimate): string {
  const minutes = Math.max(0, Math.round(estimate.durationS / 60));
  const time =
    minutes >= 60 ? `${Math.floor(minutes / 60)} h ${pad2(minutes % 60)}` : `${minutes} min`;
  return `≈ ${time} · ${formatDecimal(estimate.distanceM / 1000, 1)} km`;
}

/** "Aquecimento · 10 min · Esforço 3/10". */
export function formatWorkoutStep(step: WorkoutStep): string {
  const parts = [step.label ?? STEP_NAMES[step.kind], formatStepGoal(step.duration)];
  if (step.target) parts.push(formatStepTarget(step.target));
  return parts.join(' · ');
}

function targetPhrase(step: WorkoutStep): string {
  if (!step.target) return '';
  return step.target.type === 'pace'
    ? ` a ${formatPaceTrack(step.target.secPerKm)}/km`
    : ` em esforço ${step.target.level}/10`;
}

function stepClause(step: WorkoutStep): string {
  const goal = formatStepGoal(step.duration);
  switch (step.kind) {
    case 'warmup':
      return `aqueça ${goal}`;
    case 'run':
      return `corra ${goal}${targetPhrase(step)}`;
    case 'interval':
      return `faça um tiro de ${goal}${targetPhrase(step)}`;
    case 'recovery':
      return `recupere ${goal}`;
    case 'cooldown':
      return `desaqueça ${goal}`;
  }
}

function nodeClause(node: WorkoutNode): string {
  if (!isRepeat(node)) return stepClause(node);
  const [first, second] = node.steps;
  // The classic shape: "faça 6 tiros de 400 m com 2 min de recuperação".
  if (node.steps.length <= 2 && first?.kind === 'interval') {
    const rest =
      second?.kind === 'recovery' ? ` com ${formatStepGoal(second.duration)} de recuperação` : '';
    return `faça ${node.count} tiros de ${formatStepGoal(first.duration)}${targetPhrase(first)}${rest}`;
  }
  return `repita ${node.count} vezes: ${node.steps.map(stepClause).join(' e ')}`;
}

/**
 * The workout in one sentence, for workouts without a standard explanation:
 * "Aqueça 10 min, depois faça 6 tiros de 400 m com 2 min de recuperação e desaqueça 10 min."
 */
export function formatWorkoutDescription(workout: Workout): string {
  const clauses = workout.nodes.map(nodeClause);
  if (clauses.length === 0) return '';
  const [head, ...tail] = clauses;
  let text = head!;
  tail.forEach((clause, index) => {
    text += index === tail.length - 1 ? ` e ${clause}` : `, depois ${clause}`;
  });
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

// ---------------------------------------------------------------------------
// Workout reminders
// ---------------------------------------------------------------------------

/** Clock time of a reminder: "07:00", "18:30". */
export function formatClockTime(time: { hour: number; minute: number }): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(time.hour)}:${pad(time.minute)}`;
}

/** Reminder text: "Hoje: Treino de tiros · 40 min" (+ "e mais 1 treino" on a double day). */
export function formatReminderBody(title: string, minutes: number, others = 0): string {
  const base = `Hoje: ${title} · ${minutes} min`;
  if (others <= 0) return base;
  return `${base} e mais ${others} ${others === 1 ? 'treino' : 'treinos'}`;
}

/** Lowercases only the first letter: keeps proper nouns ("tendão de Aquiles"). */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Compound regions whose second noun takes its own article. */
const COMPOUND_REGION: Partial<Record<BodyRegion, [string, string]>> = {
  wrist: ['punho e mão', 'punho e a mão'],
  groin: ['virilha e adutores', 'virilha e os adutores'],
};

/**
 * Region with its article: "o joelho direito", "a panturrilha esquerda" (`the`) or with the
 * contraction of "em": "no joelho direito", "na panturrilha esquerda" (`in`).
 */
export function formatRegion(
  region: BodyRegion,
  side: BodySide,
  form: 'the' | 'in' = 'the',
): string {
  const feminine = REGION_INFO[region].gender === 'feminine';
  let name = lowerFirst(describeRegion(region, side));
  const compound = COMPOUND_REGION[region];
  if (compound) {
    const [plain, withArticle] = compound;
    const second =
      form === 'in'
        ? withArticle.replace(' e a ', ' e na ').replace(' e os ', ' e nos ')
        : withArticle;
    name = name.replace(plain, second);
  }
  const article = form === 'in' ? (feminine ? 'na' : 'no') : feminine ? 'a' : 'o';
  return `${article} ${name}`;
}

/** "no joelho direito" — the region after "em". */
export function formatRegionIn(region: BodyRegion, side: BodySide): string {
  return formatRegion(region, side, 'in');
}

/** "a, b e c" (pt-BR list). */
export function formatList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

/** "no joelho direito e na panturrilha esquerda". */
export function formatRegionsIn(
  regions: readonly { region: BodyRegion; side: BodySide }[],
): string {
  return formatList(regions.map((r) => formatRegionIn(r.region, r.side)));
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** "quinta", or "amanhã" for the day after `today` (local calendar days). */
export function formatRelativeDay(date: Date, today: Date): string {
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const sameDay =
    date.getFullYear() === tomorrow.getFullYear() &&
    date.getMonth() === tomorrow.getMonth() &&
    date.getDate() === tomorrow.getDate();
  return sameDay ? 'amanhã' : WEEKDAYS[date.getDay()]!;
}

/** "2h15", "45 min" (training volume). */
export function formatTrainingTime(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return `${rounded} min`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h}h` : `${h}h${pad2(m)}`;
}
