import type { PlanSession } from '@/domain/training/training-plan';
import { SESSION_TITLES } from '@/domain/training/workout-generator';
import { DEFAULT_BASE_PACE, estimateWorkout } from '@/domain/training/workout-model';

/** Title of a plan session: its written workout's name, or the session type. */
export function sessionTitle(session: PlanSession): string {
  return session.workout?.title ?? SESSION_TITLES[session.type];
}

/** Minutes of a plan session: estimated from its steps when it has written ones. */
export function sessionMinutes(session: PlanSession, basePace: number | null): number {
  if (!session.workout) return session.durationMin;
  return Math.round(estimateWorkout(session.workout, basePace ?? DEFAULT_BASE_PACE).durationS / 60);
}
