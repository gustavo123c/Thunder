import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { PlanRequest } from '@/domain/training/training-plan';

import {
  createPlan,
  deletePlan,
  fetchPlan,
  type SavedPlan,
  setCompletedSessions,
} from '../api/plans.api';

const planKey = (userId: string) => ['plan', userId] as const;

export function usePlan(userId: string) {
  return useQuery({ queryKey: planKey(userId), queryFn: () => fetchPlan(userId) });
}

export function useCreatePlan(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ request, startDate }: { request: PlanRequest; startDate: string }) =>
      createPlan(userId, request, startDate),
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}

export function useDeletePlan(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deletePlan(userId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}

/** Marks a plan session as done (e.g. after its run is saved). Idempotent. */
export function useCompletePlanSession(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionKey: string) => {
      const plan =
        queryClient.getQueryData<SavedPlan | null>(planKey(userId)) ?? (await fetchPlan(userId));
      if (!plan || plan.completed.includes(sessionKey)) return;
      await setCompletedSessions(plan.id, [...plan.completed, sessionKey]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planKey(userId) }),
  });
}
