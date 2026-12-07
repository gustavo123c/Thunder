/**
 * Sends the training outbox to the server and lays pending changes over server data, so
 * the screens always show the latest local edits, online or not.
 */
import { insertPlan, type SavedPlan, updatePlan } from './api/plans.api';
import {
  deleteSavedWorkout,
  type SavedWorkoutEntry,
  upsertSavedWorkout,
} from './api/saved-workouts.api';
import { useTrainingOutbox } from './store/training-outbox.store';

let running: Promise<void> | null = null;

async function flushOnce(userId: string): Promise<void> {
  const outbox = useTrainingOutbox.getState();
  let failure: unknown = null;

  for (const [id, entry] of Object.entries(outbox.newPlans)) {
    if (entry.userId !== userId) continue;
    try {
      await insertPlan(userId, entry.plan);
      useTrainingOutbox.getState().settle('newPlans', id, entry.at);
    } catch (error) {
      failure ??= error;
    }
  }
  for (const [id, entry] of Object.entries(outbox.planPatches)) {
    if (entry.userId !== userId) continue;
    try {
      await updatePlan(id, entry.patch);
      useTrainingOutbox.getState().settle('planPatches', id, entry.at);
    } catch (error) {
      failure ??= error;
    }
  }
  for (const [id, entry] of Object.entries(outbox.workouts)) {
    if (entry.userId !== userId) continue;
    try {
      if (entry.op === 'delete') await deleteSavedWorkout(id);
      else await upsertSavedWorkout(userId, { workout: entry.workout, favorite: entry.favorite });
      useTrainingOutbox.getState().settle('workouts', id, entry.at);
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
}

/** Sends every waiting change of the user; rejects if any of them failed (they stay queued). */
export function flushTrainingOutbox(userId: string): Promise<void> {
  // A change queued while a flush runs is sent by a second pass right after it.
  if (running) return running.catch(() => undefined).then(() => flushTrainingOutbox(userId));
  running = flushOnce(userId).finally(() => {
    running = null;
  });
  return running;
}

export function hasPendingChanges(userId: string): boolean {
  const { newPlans, planPatches, workouts } = useTrainingOutbox.getState();
  return [newPlans, planPatches, workouts].some((entries) =>
    Object.values(entries).some((e) => e.userId === userId),
  );
}

/** Server plans with the waiting patches applied and the plans not saved yet on top. */
export function mergePlans(server: readonly SavedPlan[], userId: string): SavedPlan[] {
  const { newPlans, planPatches } = useTrainingOutbox.getState();
  const created: SavedPlan[] = Object.values(newPlans)
    .filter((e) => e.userId === userId && !server.some((p) => p.id === e.plan.id))
    .sort((a, b) => b.at - a.at)
    .map(({ plan }) => ({
      id: plan.id,
      name: plan.name,
      goal: plan.goal,
      startDate: plan.startDate,
      plan: plan.plan,
      original: plan.original,
      completed: [],
      isActive: false,
      createdAt: new Date().toISOString(),
    }));
  // The newest plan created on the device is the active one until the server says so.
  if (created[0]) created[0].isActive = true;
  const patched = server.map((plan) => {
    const pending = planPatches[plan.id];
    const withPatch = pending ? applyPlanPatch(plan, pending.patch) : plan;
    return created.length > 0 ? { ...withPatch, isActive: false } : withPatch;
  });
  return [...created, ...patched];
}

export function applyPlanPatch(
  plan: SavedPlan,
  patch: { plan?: SavedPlan['plan']; name?: string; startDate?: string },
): SavedPlan {
  return {
    ...plan,
    ...(patch.plan ? { plan: patch.plan } : {}),
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.startDate ? { startDate: patch.startDate } : {}),
  };
}

/** Server workouts with waiting saves and deletes applied (favorites first). */
export function mergeSavedWorkouts(
  server: readonly SavedWorkoutEntry[],
  userId: string,
): SavedWorkoutEntry[] {
  const { workouts } = useTrainingOutbox.getState();
  const byId = new Map(server.map((entry) => [entry.id, entry]));
  for (const [id, pending] of Object.entries(workouts)) {
    if (pending.userId !== userId) continue;
    if (pending.op === 'delete') byId.delete(id);
    else {
      byId.set(id, {
        id,
        workout: pending.workout,
        favorite: pending.favorite,
        updatedAt: new Date(pending.at).toISOString(),
      });
    }
  }
  return [...byId.values()].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt),
  );
}
