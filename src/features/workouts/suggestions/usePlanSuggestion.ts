import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';

import type { PainEntry } from '@/domain/health/body-regions';
import {
  ADJUSTMENT_WINDOW_DAYS,
  applyPlanAdjustment,
  type PlanAdjustment,
  suggestPlanAdjustment,
} from '@/domain/training/plan-adjustment';
import { localIsoDate } from '@/domain/training/training-plan';

import { fetchRecentFeedback } from '../api/run-feedback.api';
import { useEditPlan, usePlan } from '../hooks/usePlan';
import { usePlanSuggestionStore } from '../store/plan-suggestion.store';

const NO_PAINS: readonly PainEntry[] = [];

export type PlanSuggestionInput = {
  /** Open pains from the Check-up; ignored without health consent. */
  pains?: readonly PainEntry[];
  /** The runner allowed the use of health data (pains, post-run feedback). */
  healthAllowed: boolean;
};

function daysFrom(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * The adjustment suggested for the active plan (or null) and what accepting or ignoring it
 * does. Accepting is a normal plan edit: applied at once, kept on the device and sent by
 * the training outbox; "Restaurar plano original" still undoes it.
 */
export function usePlanSuggestion(userId: string, { pains, healthAllowed }: PlanSuggestionInput) {
  const [today] = useState(() => new Date());
  const { data: saved } = usePlan(userId);
  const editPlan = useEditPlan(userId);
  const snoozedUntil = usePlanSuggestionStore((s) =>
    saved ? s.snoozedUntil[saved.id] : undefined,
  );
  const snooze = usePlanSuggestionStore((s) => s.snooze);

  const feedback = useQuery({
    queryKey: ['run-feedback', userId, 'recent'],
    queryFn: () =>
      fetchRecentFeedback(userId, daysFrom(today, -ADJUSTMENT_WINDOW_DAYS).toISOString()),
    enabled: healthAllowed,
  });

  const todayIso = localIsoDate(today);
  const snoozed = snoozedUntil !== undefined && todayIso < snoozedUntil;
  // Without consent, feedback and pains are not used at all (missed sessions still are).
  const feedbackData = healthAllowed ? feedback.data : undefined;
  const painData = healthAllowed ? (pains ?? NO_PAINS) : NO_PAINS;
  // With consent, wait for the feedback so the card doesn't change right after appearing.
  const waiting = healthAllowed && feedback.isPending;

  const adjustment = useMemo<PlanAdjustment | null>(() => {
    if (!saved || snoozed || waiting) return null;
    return suggestPlanAdjustment({
      plan: saved.plan,
      startDate: saved.startDate,
      completed: saved.completed,
      today,
      feedback: feedbackData ?? [],
      pains: painData,
    });
  }, [saved, snoozed, waiting, today, feedbackData, painData]);

  const until = localIsoDate(daysFrom(today, ADJUSTMENT_WINDOW_DAYS));

  const accept = useCallback(() => {
    if (!saved || !adjustment) return;
    editPlan(saved.id, { plan: applyPlanAdjustment(saved.plan, adjustment) });
    snooze(saved.id, until);
  }, [saved, adjustment, editPlan, snooze, until]);

  const ignore = useCallback(() => {
    if (saved) snooze(saved.id, until);
  }, [saved, snooze, until]);

  return {
    adjustment,
    startDate: saved?.startDate ?? null,
    canRestore: Boolean(saved?.original),
    accept,
    ignore,
  };
}
