import type { Profile, ProfileUpdate } from '@/domain/types/profile';
import { supabase } from '@/services/supabase/client';

import { profileFromRow, profileUpdateToRows } from '../profile.mapper';

/** Postgres unique_violation — raised when the username is already taken. */
export const UNIQUE_VIOLATION = '23505';

export class UsernameTakenError extends Error {
  constructor() {
    super('username_taken');
    this.name = 'UsernameTakenError';
  }
}

/** The signed-in user's profile: public row plus the owner-only personal data. */
export async function fetchProfile(userId: string): Promise<Profile> {
  const [profile, priv] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.from('profile_private').select('*').eq('id', userId).maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (priv.error) throw priv.error;
  return profileFromRow(profile.data, priv.data);
}

export async function isUsernameTaken(username: string, ownUserId: string): Promise<boolean> {
  // `username` is citext, so eq() is case-insensitive.
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .neq('id', ownUserId)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

type UpdateOptions = {
  /** Marks onboarding as done in the same write. */
  completeOnboarding?: boolean;
};

export async function updateProfile(
  userId: string,
  update: ProfileUpdate,
  { completeOnboarding = false }: UpdateOptions = {},
): Promise<Profile> {
  const rows = profileUpdateToRows(update);
  if (completeOnboarding) rows.profile.onboarded_at = new Date().toISOString();

  // Private data first: onboarding is only marked done once everything is saved.
  if (Object.keys(rows.private).length > 0) {
    const { error } = await supabase.from('profile_private').update(rows.private).eq('id', userId);
    if (error) throw error;
  }
  if (Object.keys(rows.profile).length > 0) {
    const { error } = await supabase.from('profiles').update(rows.profile).eq('id', userId);
    if (error) {
      if (error.code === UNIQUE_VIOLATION) throw new UsernameTakenError();
      throw error;
    }
  }
  return fetchProfile(userId);
}
