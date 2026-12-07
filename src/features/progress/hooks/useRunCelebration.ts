import { useMemo } from 'react';

import {
  celebrationHighlights,
  type Highlight,
  medalsUnlockedBy,
} from '@/domain/insights/celebration';
import type { AchievementId, RecordEntry } from '@/domain/insights/records';

import { useUnlockedAchievements } from './useAchievements';
import { useActivity } from './useActivity';

/** The run being celebrated: local data first, `id` once the server has it. */
export type CelebratedRun = {
  /** Server id; null while the upload is still running (or offline). */
  id: string | null;
  /** Local id, used until the server id exists. */
  localId: string;
  startedAt: string;
  distanceM: number;
  movingTimeS: number;
};

export type RunCelebrationData = {
  /** False while the activity history (server) is still loading. */
  ready: boolean;
  /** Medals this run unlocked and that were not stored yet. */
  medals: AchievementId[];
  highlights: Highlight[];
};

/**
 * Medals and highlights for a just-finished run, computed from the cached activity plus
 * the local run, so they don't wait for the upload or for the activity refetch.
 */
export function useRunCelebration(
  userId: string,
  run: CelebratedRun,
  allTime?: { runs: number; distanceM: number },
): RunCelebrationData {
  const activity = useActivity(userId);
  const stored = useUnlockedAchievements(userId);
  const key = run.id ?? run.localId;

  const entries = useMemo<RecordEntry[] | null>(() => {
    if (!activity.data) return null;
    const self: RecordEntry = {
      id: key,
      startedAt: run.startedAt,
      distanceM: run.distanceM,
      movingTimeS: run.movingTimeS,
    };
    // After the upload the refetched activity contains the run too: keep one copy.
    return [...activity.data.filter((e) => e.id !== key), self];
  }, [activity.data, key, run.startedAt, run.distanceM, run.movingTimeS]);

  const medals = useMemo(() => {
    if (!entries || !stored.isSuccess) return [];
    const already = new Set(stored.data.map((a) => a.id));
    return medalsUnlockedBy(entries, key, allTime).filter((id) => !already.has(id));
  }, [entries, key, allTime, stored.data, stored.isSuccess]);

  const highlights = useMemo(
    () => (entries ? celebrationHighlights(entries, key, new Date(), allTime, 4) : []),
    [entries, key, allTime],
  );

  return {
    ready: entries !== null && (stored.isSuccess || stored.isError),
    medals,
    highlights,
  };
}
