import type { TrainingPlan } from '@/domain/training/training-plan';
import type { RunnerGoal } from '@/domain/types/profile';
import type { TrainingLevel } from '@/domain/training/workout-generator';
import type { Json } from '@/services/supabase/database.types';
import { supabase } from '@/services/supabase/client';

export type SavedPlan = {
  id: string;
  /** Shown as the plan's title; older plans have none (the goal's title is used). */
  name: string | null;
  goal: RunnerGoal;
  /** Local calendar date the plan starts, "YYYY-MM-DD". */
  startDate: string;
  plan: TrainingPlan;
  /** The version the app generated, for "Restaurar plano original"; null when built by hand. */
  original: TrainingPlan | null;
  completed: string[];
  isActive: boolean;
  createdAt: string;
};

/** Fields the runner can change on a plan (sent as one patch). */
export type PlanPatch = { plan?: TrainingPlan; name?: string; startDate?: string };

export type NewPlan = {
  /** Created on the device, so a plan can be saved again after a failed attempt. */
  id: string;
  name: string;
  goal: RunnerGoal;
  level: TrainingLevel;
  startDate: string;
  plan: TrainingPlan;
  original: TrainingPlan | null;
};

function isPlan(value: unknown): value is TrainingPlan {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as Partial<TrainingPlan>).weeks)
  );
}

/** Every plan of the user, the active one first, then the most recent. */
export async function fetchPlans(userId: string): Promise<SavedPlan[]> {
  const { data, error } = await supabase
    .from('training_plans')
    .select('id, name, goal, start_date, plan, original_plan, completed, is_active, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? [])
    .filter((row) => isPlan(row.plan))
    .map((row) => ({
      id: row.id,
      name: row.name,
      goal: row.goal,
      startDate: row.start_date,
      plan: row.plan as unknown as TrainingPlan,
      original: isPlan(row.original_plan) ? row.original_plan : null,
      completed: row.completed,
      isActive: row.is_active,
      createdAt: row.created_at,
    }))
    .sort((a, b) => Number(b.isActive) - Number(a.isActive));
}

/** Saves a new plan and makes it the active one. Safe to call again after a failure. */
export async function insertPlan(userId: string, plan: NewPlan): Promise<void> {
  const sessionsPerWeek = Math.max(0, ...plan.plan.weeks.map((w) => w.sessions.length));
  const { error } = await supabase.from('training_plans').insert({
    id: plan.id,
    user_id: userId,
    name: plan.name,
    goal: plan.goal,
    level: plan.level,
    weeks: plan.plan.weeks.length,
    sessions_per_week: Math.min(7, sessionsPerWeek),
    start_date: plan.startDate,
    plan: plan.plan as unknown as Json,
    original_plan: plan.original as unknown as Json,
    is_active: false,
  });
  // 23505 on the primary key: an earlier attempt already saved it.
  if (error && error.code !== '23505') throw error;
  await activatePlan(plan.id);
}

export async function activatePlan(planId: string): Promise<void> {
  const { error } = await supabase.rpc('activate_training_plan', { p_plan_id: planId });
  if (error) throw error;
}

export async function updatePlan(planId: string, patch: PlanPatch): Promise<void> {
  const { error } = await supabase
    .from('training_plans')
    .update({
      ...(patch.plan ? { plan: patch.plan as unknown as Json } : {}),
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.startDate ? { start_date: patch.startDate } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', planId);
  if (error) throw error;
}

export async function deletePlan(planId: string): Promise<void> {
  const { error } = await supabase.from('training_plans').delete().eq('id', planId);
  if (error) throw error;
}

export async function setCompletedSessions(planId: string, completed: string[]): Promise<void> {
  const { error } = await supabase.from('training_plans').update({ completed }).eq('id', planId);
  if (error) throw error;
}
