import {
  generateTrainingPlan,
  type PlanRequest,
  type TrainingPlan,
} from '@/domain/training/training-plan';
import type { Json } from '@/services/supabase/database.types';
import { supabase } from '@/services/supabase/client';

export type SavedPlan = {
  id: string;
  /** Local calendar date the plan starts, "YYYY-MM-DD". */
  startDate: string;
  plan: TrainingPlan;
  completed: string[];
};

function isPlan(value: unknown): value is TrainingPlan {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as Partial<TrainingPlan>).weeks)
  );
}

export async function fetchPlan(userId: string): Promise<SavedPlan | null> {
  const { data, error } = await supabase
    .from('training_plans')
    .select('id, start_date, plan, completed')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data || !isPlan(data.plan)) return null;
  return { id: data.id, startDate: data.start_date, plan: data.plan, completed: data.completed };
}

/** Replaces the user's plan (one per user) with a new one starting on `startDate`. */
export async function createPlan(
  userId: string,
  request: PlanRequest,
  startDate: string,
): Promise<void> {
  const { error: deleteError } = await supabase
    .from('training_plans')
    .delete()
    .eq('user_id', userId);
  if (deleteError) throw deleteError;
  const { error } = await supabase.from('training_plans').insert({
    user_id: userId,
    goal: request.goal,
    level: request.level,
    weeks: request.weeks,
    sessions_per_week: request.sessionsPerWeek,
    start_date: startDate,
    plan: generateTrainingPlan(request) as unknown as Json,
  });
  if (error) throw error;
}

export async function deletePlan(userId: string): Promise<void> {
  const { error } = await supabase.from('training_plans').delete().eq('user_id', userId);
  if (error) throw error;
}

export async function setCompletedSessions(planId: string, completed: string[]): Promise<void> {
  const { error } = await supabase.from('training_plans').update({ completed }).eq('id', planId);
  if (error) throw error;
}
