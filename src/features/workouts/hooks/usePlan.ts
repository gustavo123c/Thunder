import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useCallback } from 'react';

import { showToast } from '@/components/ui/Toast';
import type { TrainingPlan } from '@/domain/training/training-plan';
import type { TrainingLevel } from '@/domain/training/workout-generator';
import type { RunnerGoal } from '@/domain/types/profile';

import {
  activatePlan,
  deletePlan,
  fetchPlans,
  type PlanPatch,
  type SavedPlan,
  setCompletedSessions,
} from '../api/plans.api';
import { useTrainingOutbox } from '../store/training-outbox.store';
import { applyPlanPatch, flushTrainingOutbox, mergePlans } from '../sync';

const planKey = (userId: string) => ['plan', userId] as const;

let offlineNoticeShown = false;
function noticeOffline() {
  if (offlineNoticeShown) return;
  offlineNoticeShown = true;
  showToast('Sem conexão: as mudanças ficam no aparelho e são enviadas depois.');
}

async function loadPlans(userId: string): Promise<SavedPlan[]> {
  // Waiting edits go first, so the server copy that comes back already has them.
  await flushTrainingOutbox(userId).catch(() => undefined);
  return mergePlans(await fetchPlans(userId), userId);
}

/** All the user's plans: the active one first. */
export function usePlans(userId: string) {
  return useQuery({ queryKey: planKey(userId), queryFn: () => loadPlans(userId) });
}

const activeOf = (plans: SavedPlan[]) => plans.find((p) => p.isActive) ?? null;

/** The active plan, or null. */
export function usePlan(userId: string) {
  return useQuery({
    queryKey: planKey(userId),
    queryFn: () => loadPlans(userId),
    select: activeOf,
  });
}

/** One plan by id (the active one when no id is given). */
export function usePlanById(userId: string, planId: string | undefined) {
  return useQuery({
    queryKey: planKey(userId),
    queryFn: () => loadPlans(userId),
    select: (plans: SavedPlan[]) =>
      (planId ? plans.find((p) => p.id === planId) : activeOf(plans)) ?? null,
  });
}

/**
 * Applies a change to a plan right away on screen, keeps it on the device and sends it in
 * the background. Offline, it is sent the next time the plans load.
 */
export function useEditPlan(userId: string) {
  const queryClient = useQueryClient();
  const queue = useTrainingOutbox((s) => s.queuePlanPatch);
  return useCallback(
    (planId: string, patch: PlanPatch) => {
      queue(userId, planId, patch);
      queryClient.setQueryData<SavedPlan[]>(planKey(userId), (plans) =>
        plans?.map((p) => (p.id === planId ? applyPlanPatch(p, patch) : p)),
      );
      flushTrainingOutbox(userId).catch(noticeOffline);
    },
    [queryClient, queue, userId],
  );
}

export type CreatePlanInput = {
  name: string;
  goal: RunnerGoal;
  level: TrainingLevel;
  startDate: string;
  plan: TrainingPlan;
  /** Generated plans keep their first version; plans built by hand have none. */
  keepOriginal: boolean;
};

/** Creates a plan and makes it the active one (kept on the device until it is saved). */
export function useCreatePlan(userId: string) {
  const queryClient = useQueryClient();
  const queue = useTrainingOutbox((s) => s.queueNewPlan);
  return useMutation({
    mutationFn: async (input: CreatePlanInput): Promise<string> => {
      const id = randomUUID();
      queue(userId, {
        id,
        name: input.name,
        goal: input.goal,
        level: input.level,
        startDate: input.startDate,
        plan: input.plan,
        original: input.keepOriginal ? input.plan : null,
      });
      queryClient.setQueryData<SavedPlan[]>(planKey(userId), (plans) =>
        mergePlans(
          (plans ?? []).filter((p) => p.id !== id),
          userId,
        ),
      );
      await flushTrainingOutbox(userId).catch(noticeOffline);
      return id;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}

export function useActivatePlan(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: activatePlan,
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}

/** Deletes a plan; when it was the active one, the most recent other plan takes its place. */
export function useDeletePlan(userId: string) {
  const queryClient = useQueryClient();
  const drop = useTrainingOutbox((s) => s.dropPlan);
  return useMutation({
    mutationFn: async (planId: string) => {
      const plans = queryClient.getQueryData<SavedPlan[]>(planKey(userId)) ?? [];
      const removed = plans.find((p) => p.id === planId);
      const pendingOnly = Boolean(useTrainingOutbox.getState().newPlans[planId]);
      drop(planId);
      if (!pendingOnly) await deletePlan(planId);
      const next = plans.find((p) => p.id !== planId);
      if (removed?.isActive && next && !next.isActive) await activatePlan(next.id);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}

/** Marks a session of the active plan as done or not. */
export function useSetSessionDone(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ planId, key, done }: { planId: string; key: string; done: boolean }) => {
      const plans = queryClient.getQueryData<SavedPlan[]>(planKey(userId)) ?? [];
      const plan = plans.find((p) => p.id === planId);
      if (!plan) return;
      const completed = done
        ? [...new Set([...plan.completed, key])]
        : plan.completed.filter((k) => k !== key);
      await setCompletedSessions(planId, completed);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}

/** Marks a session of the active plan as done (e.g. after its run is saved). Idempotent. */
export function useCompletePlanSession(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionKey: string) => {
      const plans =
        queryClient.getQueryData<SavedPlan[]>(planKey(userId)) ?? (await loadPlans(userId));
      const plan = activeOf(plans);
      if (!plan || plan.completed.includes(sessionKey)) return;
      await setCompletedSessions(plan.id, [...plan.completed, sessionKey]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}
