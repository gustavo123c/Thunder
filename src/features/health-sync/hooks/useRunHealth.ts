import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import {
  type HeartRateSummary,
  maxHeartRateFromBirthDate,
  summarizeHeartRate,
} from '@/domain/health/heart-rate';
import { getHealthAdapter, type HealthWorkout } from '@/services/health';
import { reportIssue } from '@/services/monitoring';

import { useHealthSyncStore } from '../store/health-sync.store';

/** Saves in progress, so a re-render before `markSaved` does not write the run twice. */
const saving = new Set<string>();

/**
 * After a run: writes it to the health app once and reads the heart rate a watch recorded
 * during it. Only with the integration on and the health-data consent (`allowed`).
 */
export function useRunHealth(
  run: HealthWorkout,
  { allowed, birthDate }: { allowed: boolean; birthDate: string | null },
) {
  const adapter = getHealthAdapter();
  const enabled = useHealthSyncStore((s) => s.enabled);
  const alreadySaved = useHealthSyncStore((s) => s.savedRunIds.includes(run.clientId));
  const markSaved = useHealthSyncStore((s) => s.markSaved);
  const active = Boolean(adapter && enabled && allowed);

  useEffect(() => {
    if (!active || !adapter || alreadySaved || saving.has(run.clientId)) return;
    saving.add(run.clientId);
    adapter
      .saveWorkout(run)
      .then(() => markSaved(run.clientId))
      .catch((error: unknown) =>
        reportIssue('Health workout save failed', { feature: 'health_sync' }, error),
      )
      .finally(() => saving.delete(run.clientId));
  }, [active, adapter, alreadySaved, markSaved, run]);

  const heartRate = useQuery<HeartRateSummary | null>({
    queryKey: ['heart-rate', run.clientId],
    enabled: active,
    queryFn: async () => {
      const samples = await adapter!.readHeartRate(run.startedAt, run.endedAt);
      const maxHr = maxHeartRateFromBirthDate(birthDate, new Date(run.startedAt));
      return summarizeHeartRate(samples, run.startedAt, run.endedAt, maxHr);
    },
  });

  return { active, heartRate };
}
