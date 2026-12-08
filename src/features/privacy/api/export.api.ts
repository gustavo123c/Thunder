/**
 * Reads everything the signed-in runner has in the database, for "Exportar meus dados".
 * Every query is filtered by the runner's id (RLS would allow more on some tables, like
 * public profiles and runs, but the export is only about the runner).
 */
import type { ExportData, ExportRun } from '@/domain/export/archive';
import type { TrackPoint } from '@/domain/export/gpx';
import { supabase } from '@/services/supabase/client';
import { parseRunTrack } from '@/services/supabase/track-json';

const PAGE = 1000;

type Page = { data: unknown[] | null; error: unknown };

/** All rows of a query, 1000 at a time (PostgREST caps each response). */
async function all(page: (from: number, to: number) => PromiseLike<Page>): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

const RUN_COLUMNS =
  'id, title, description, visibility, started_at, ended_at, distance_m, moving_time_s, ' +
  'elapsed_time_s, avg_pace_s_per_km, best_pace_s_per_km, elevation_gain_m, calories_kcal, ' +
  'created_at, updated_at';

export async function fetchExportData(userId: string): Promise<ExportData> {
  const [profile, privateProfile] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, username, full_name, avatar_url, level, goal_target_pace_s_per_km, onboarded_at, created_at, updated_at',
      )
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('profile_private')
      .select('birth_date, sex, height_cm, weight_kg, main_goal, health_consent_at, updated_at')
      .eq('id', userId)
      .maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (privateProfile.error) throw privateProfile.error;
  const healthAllowed = Boolean(privateProfile.data?.health_consent_at);

  const [runs, trainingPlans, savedWorkouts, generatedWorkouts, achievements, termsAcceptances] =
    await Promise.all([
      all((from, to) =>
        supabase
          .from('runs')
          .select(RUN_COLUMNS)
          .eq('user_id', userId)
          .order('started_at')
          .range(from, to),
      ),
      all((from, to) =>
        supabase
          .from('training_plans')
          .select('*')
          .eq('user_id', userId)
          .order('created_at')
          .range(from, to),
      ),
      all((from, to) =>
        supabase
          .from('saved_workouts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at')
          .range(from, to),
      ),
      all((from, to) =>
        supabase
          .from('generated_workouts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at')
          .range(from, to),
      ),
      all((from, to) =>
        supabase
          .from('user_achievements')
          .select('*')
          .eq('user_id', userId)
          .order('unlocked_at')
          .range(from, to),
      ),
      all((from, to) =>
        supabase
          .from('terms_acceptances')
          .select('*')
          .eq('user_id', userId)
          .order('accepted_at')
          .range(from, to),
      ),
    ]);

  // Health data: not even read without consent.
  const health = healthAllowed
    ? await Promise.all([
        all((from, to) =>
          supabase
            .from('pain_logs')
            .select('*')
            .eq('user_id', userId)
            .order('created_at')
            .range(from, to),
        ),
        all((from, to) =>
          supabase
            .from('health_anamnese')
            .select('*')
            .eq('user_id', userId)
            .order('created_at')
            .range(from, to),
        ),
        all((from, to) =>
          supabase
            .from('run_feedback')
            .select('*')
            .eq('user_id', userId)
            .order('created_at')
            .range(from, to),
        ),
      ]).then(([pains, anamnese, runFeedback]) => ({ pains, anamnese, runFeedback }))
    : null;

  return {
    profile: profile.data ? { ...profile.data, ...(privateProfile.data ?? {}) } : null,
    runs: (runs as Record<string, unknown>[]).map((row): ExportRun => ({
      ...row,
      id: String(row.id),
      title: String(row.title ?? ''),
      description: typeof row.description === 'string' ? row.description : null,
      startedAt: String(row.started_at),
    })),
    trainingPlans,
    savedWorkouts,
    generatedWorkouts,
    achievements,
    termsAcceptances,
    health,
  };
}

/** The runner's own GPS track of one run (empty for someone else's run). */
export async function fetchRunTrack(runId: string): Promise<TrackPoint[]> {
  const { data, error } = await supabase.rpc('get_my_run_track', { p_run_id: runId });
  if (error) throw error;
  return parseRunTrack(data);
}
