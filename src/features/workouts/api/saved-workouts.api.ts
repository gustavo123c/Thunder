import { isWorkout, type Workout } from '@/domain/training/workout-model';
import type { Json } from '@/services/supabase/database.types';
import { supabase } from '@/services/supabase/client';

/** A workout the runner built or kept, outside any plan. */
export type SavedWorkoutEntry = {
  id: string;
  workout: Workout;
  favorite: boolean;
  updatedAt: string;
};

export async function fetchSavedWorkouts(userId: string): Promise<SavedWorkoutEntry[]> {
  const { data, error } = await supabase
    .from('saved_workouts')
    .select('id, workout, favorite, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? [])
    .filter((row) => isWorkout(row.workout))
    .map((row) => ({
      id: row.id,
      // The row id is the workout id (set when it was first saved).
      workout: { ...(row.workout as unknown as Workout), id: row.id },
      favorite: row.favorite,
      updatedAt: row.updated_at,
    }));
}

/** Creates or updates the workout (update first, insert when it doesn't exist yet). */
export async function upsertSavedWorkout(
  userId: string,
  entry: { workout: Workout; favorite: boolean },
): Promise<void> {
  const fields = {
    title: entry.workout.title.trim(),
    workout: entry.workout as unknown as Json,
    favorite: entry.favorite,
  };
  const { data, error } = await supabase
    .from('saved_workouts')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', entry.workout.id)
    .select('id');
  if (error) throw error;
  if (data && data.length > 0) return;
  const { error: insertError } = await supabase
    .from('saved_workouts')
    .insert({ id: entry.workout.id, user_id: userId, ...fields });
  if (insertError) throw insertError;
}

export async function deleteSavedWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('saved_workouts').delete().eq('id', id);
  if (error) throw error;
}
