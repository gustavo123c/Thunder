import type { Json } from './database.types';

/**
 * Helpers between the generated row types and the app's own types.
 *
 * The generated types are as wide as Postgres knows: a `text` column with a
 * CHECK constraint is just `string`, and a `jsonb not null` column takes
 * `NonNullable<Json>`. These keep the conversions in one place.
 */

/** A domain object stored in a jsonb column. */
export function toJsonb(value: object): NonNullable<Json> {
  return value as unknown as NonNullable<Json>;
}

/**
 * Narrows a text column guarded by a CHECK constraint to its allowed values;
 * anything else (a value added by a newer app version, a manual edit) is `null`.
 */
export function oneOf<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
): T | null {
  return value != null && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}
