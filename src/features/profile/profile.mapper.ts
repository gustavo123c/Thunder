import { BODY_SEXES, type Profile, type ProfileUpdate } from '@/domain/types/profile';
import type { Database } from '@/services/supabase/database.types';
import { oneOf } from '@/services/supabase/db-values';

type Tables = Database['public']['Tables'];
/** Stored columns only (`author_json` is a computed field, not selected by `*`). */
type ProfileRow = Omit<Tables['profiles']['Row'], Tables['profiles']['ComputedFields']>;
type PrivateRow = Tables['profile_private']['Row'];
type ProfileRowUpdate = Tables['profiles']['Update'];
type PrivateRowUpdate = Tables['profile_private']['Update'];

/** Postgres numeric may arrive as string depending on the driver; normalize. */
function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Public profile + the owner-only row (null when it can't be read). */
export function profileFromRow(row: ProfileRow, priv: PrivateRow | null = null): Profile {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    level: row.level,
    weightKg: toNumber(priv?.weight_kg),
    heightCm: toNumber(priv?.height_cm),
    birthDate: priv?.birth_date ?? null,
    mainGoal: priv?.main_goal ?? null,
    goalTargetPaceSPerKm: toNumber(row.goal_target_pace_s_per_km),
    onboardedAt: row.onboarded_at,
    sex: oneOf(priv?.sex, BODY_SEXES),
    healthConsentAt: priv?.health_consent_at ?? null,
  };
}

const PUBLIC_COLUMNS = {
  username: 'username',
  fullName: 'full_name',
  level: 'level',
  goalTargetPaceSPerKm: 'goal_target_pace_s_per_km',
} as const satisfies Partial<Record<keyof ProfileUpdate, keyof ProfileRowUpdate>>;

const PRIVATE_COLUMNS = {
  weightKg: 'weight_kg',
  heightCm: 'height_cm',
  birthDate: 'birth_date',
  mainGoal: 'main_goal',
  sex: 'sex',
} as const satisfies Partial<Record<keyof ProfileUpdate, keyof PrivateRowUpdate>>;

// Every editable field must land in exactly one of the two tables.
const _allMapped: Record<keyof ProfileUpdate, string> = { ...PUBLIC_COLUMNS, ...PRIVATE_COLUMNS };
void _allMapped;

/**
 * Splits an edit into the public `profiles` row and the owner-only `profile_private` row.
 * Only fields present in `update` are sent, so partial edits never null other columns.
 */
export function profileUpdateToRows(update: ProfileUpdate): {
  profile: ProfileRowUpdate;
  private: PrivateRowUpdate;
} {
  const profile: Record<string, unknown> = {};
  const priv: Record<string, unknown> = {};
  for (const field of Object.keys(update) as (keyof ProfileUpdate)[]) {
    const value = update[field];
    if (value === undefined) continue;
    if (field in PUBLIC_COLUMNS)
      profile[PUBLIC_COLUMNS[field as keyof typeof PUBLIC_COLUMNS]] = value;
    else priv[PRIVATE_COLUMNS[field as keyof typeof PRIVATE_COLUMNS]] = value;
  }
  return { profile: profile as ProfileRowUpdate, private: priv as PrivateRowUpdate };
}
