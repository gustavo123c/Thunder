import type { PainEntry } from '@/domain/health/body-regions';
import type { RecentFeedback } from '@/domain/training/plan-adjustment';
import type { FeedbackIssue, NextPreference } from '@/domain/training/run-feedback';
import { supabase } from '@/services/supabase/client';
import { oneOf } from '@/services/supabase/db-values';

const FEEDBACK_ISSUES = [
  'breath',
  'pain',
  'pace_hard',
  'pace_easy',
  'short_time',
  'motivation',
  'nothing',
  'other',
] as const satisfies readonly FeedbackIssue[];
const NEXT_PREFERENCES = ['lighter', 'same'] as const satisfies readonly NextPreference[];

export interface SaveFeedbackInput {
  runId: string;
  userId: string;
  issues: FeedbackIssue[];
  painRegions?: PainEntry[];
  otherText?: string;
  nextPreference?: NextPreference;
  safetyAlert: boolean;
  generatedWorkoutId?: string;
}

export async function saveRunFeedback(input: SaveFeedbackInput): Promise<void> {
  const { error } = await supabase.from('run_feedback').insert({
    run_id: input.runId,
    user_id: input.userId,
    issues: input.issues,
    pain_regions: input.painRegions ?? null,
    other_text: input.otherText ?? null,
    next_preference: input.nextPreference ?? null,
    safety_alert: input.safetyAlert,
    generated_workout_id: input.generatedWorkoutId ?? null,
  });
  if (error) throw error;
}

/** The signed-in runner's post-run feedback since `sinceIso` (health data: needs consent). */
export async function fetchRecentFeedback(
  userId: string,
  sinceIso: string,
): Promise<RecentFeedback[]> {
  const { data, error } = await supabase
    .from('run_feedback')
    .select('issues, next_preference, created_at')
    .eq('user_id', userId)
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    createdAt: row.created_at,
    issues: row.issues.flatMap((issue) => oneOf(issue, FEEDBACK_ISSUES) ?? []),
    nextPreference: oneOf(row.next_preference, NEXT_PREFERENCES),
  }));
}
