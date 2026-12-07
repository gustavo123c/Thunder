import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Workout } from '@/domain/training/workout-model';

import type { NewPlan, PlanPatch } from '../api/plans.api';

/**
 * Plan and workout changes waiting to reach the server. Every edit lands here first
 * (persisted on the device), so closing the app or losing the connection never loses it;
 * `flushTrainingOutbox` sends the queue and removes what the server accepted.
 * `at` tells a newer edit apart from the one being sent.
 */
export type PendingNewPlan = { userId: string; plan: NewPlan; at: number };
export type PendingPlanPatch = { userId: string; patch: PlanPatch; at: number };
export type PendingWorkout = { userId: string; at: number } & (
  { op: 'save'; workout: Workout; favorite: boolean } | { op: 'delete' }
);

type OutboxState = {
  newPlans: Record<string, PendingNewPlan>;
  planPatches: Record<string, PendingPlanPatch>;
  workouts: Record<string, PendingWorkout>;
  queueNewPlan: (userId: string, plan: NewPlan) => void;
  /** Merges into a waiting patch, or into the plan itself while it isn't saved yet. */
  queuePlanPatch: (userId: string, planId: string, patch: PlanPatch) => void;
  queueWorkout: (id: string, pending: PendingWorkout) => void;
  dropPlan: (planId: string) => void;
  /** Removes an entry the server accepted, unless it changed while it was being sent. */
  settle: (kind: 'newPlans' | 'planPatches' | 'workouts', id: string, at: number) => void;
};

export const useTrainingOutbox = create<OutboxState>()(
  persist(
    (set) => ({
      newPlans: {},
      planPatches: {},
      workouts: {},
      queueNewPlan: (userId, plan) =>
        set((s) => ({ newPlans: { ...s.newPlans, [plan.id]: { userId, plan, at: Date.now() } } })),
      queuePlanPatch: (userId, planId, patch) =>
        set((s) => {
          const created = s.newPlans[planId];
          if (created) {
            const plan: NewPlan = {
              ...created.plan,
              ...(patch.plan ? { plan: patch.plan } : {}),
              ...(patch.name !== undefined ? { name: patch.name } : {}),
              ...(patch.startDate ? { startDate: patch.startDate } : {}),
            };
            return { newPlans: { ...s.newPlans, [planId]: { ...created, plan, at: Date.now() } } };
          }
          const previous = s.planPatches[planId]?.patch ?? {};
          return {
            planPatches: {
              ...s.planPatches,
              [planId]: { userId, patch: { ...previous, ...patch }, at: Date.now() },
            },
          };
        }),
      queueWorkout: (id, pending) => set((s) => ({ workouts: { ...s.workouts, [id]: pending } })),
      dropPlan: (planId) =>
        set((s) => {
          const { [planId]: _new, ...newPlans } = s.newPlans;
          const { [planId]: _patch, ...planPatches } = s.planPatches;
          return { newPlans, planPatches };
        }),
      settle: (kind, id, at) =>
        set((s) => {
          const entries = s[kind] as Record<string, { at: number }>;
          if (entries[id]?.at !== at) return {};
          const { [id]: _done, ...rest } = entries;
          return { [kind]: rest } as Partial<OutboxState>;
        }),
    }),
    {
      name: 'thunder.training-outbox.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        newPlans: s.newPlans,
        planPatches: s.planPatches,
        workouts: s.workouts,
      }),
    },
  ),
);
