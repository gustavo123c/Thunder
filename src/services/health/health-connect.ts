/** Health Connect through react-native-health-connect. Android native builds only. */
import {
  ExerciseType,
  getSdkStatus,
  initialize,
  insertRecords,
  type Permission,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

import type { HeartRateSample } from '@/domain/health/heart-rate';

import type { HealthAdapter } from './types';

const PERMISSIONS: Permission[] = [
  { accessType: 'write', recordType: 'ExerciseSession' },
  { accessType: 'write', recordType: 'Distance' },
  { accessType: 'write', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'HeartRate' },
];

let ready: Promise<boolean> | null = null;
function ensureInitialized(): Promise<boolean> {
  ready ??= initialize().catch(() => {
    ready = null;
    return false;
  });
  return ready;
}

const iso = (ms: number) => new Date(ms).toISOString();

export const healthConnectAdapter: HealthAdapter = {
  platform: 'health_connect',

  async isAvailable() {
    try {
      return (await getSdkStatus()) === SdkAvailabilityStatus.SDK_AVAILABLE;
    } catch {
      return false;
    }
  },

  async requestPermissions() {
    if (!(await ensureInitialized())) return false;
    const granted = await requestPermission(PERMISSIONS);
    return granted.some((p) => p.accessType === 'write' && p.recordType === 'ExerciseSession');
  },

  async saveWorkout(workout) {
    if (!(await ensureInitialized())) throw new Error('Health Connect unavailable');
    const startTime = iso(workout.startedAt);
    const endTime = iso(workout.endedAt);
    // clientRecordId makes a repeated insert update the same records instead of duplicating.
    const metadata = (kind: string) => ({ clientRecordId: `thunder-${kind}-${workout.clientId}` });
    await insertRecords([
      {
        recordType: 'ExerciseSession',
        exerciseType: ExerciseType.RUNNING,
        title: workout.title,
        startTime,
        endTime,
        metadata: metadata('session'),
      },
      {
        recordType: 'Distance',
        distance: { value: workout.distanceM, unit: 'meters' },
        startTime,
        endTime,
        metadata: metadata('distance'),
      },
      ...(workout.caloriesKcal
        ? [
            {
              recordType: 'ActiveCaloriesBurned' as const,
              energy: { value: workout.caloriesKcal, unit: 'kilocalories' as const },
              startTime,
              endTime,
              metadata: metadata('calories'),
            },
          ]
        : []),
    ]);
  },

  async readHeartRate(startMs, endMs) {
    if (!(await ensureInitialized())) return [];
    const samples: HeartRateSample[] = [];
    let pageToken: string | undefined;
    do {
      const page = await readRecords('HeartRate', {
        timeRangeFilter: { operator: 'between', startTime: iso(startMs), endTime: iso(endMs) },
        ...(pageToken ? { pageToken } : {}),
      });
      for (const record of page.records) {
        for (const s of record.samples) {
          samples.push({ time: new Date(s.time).getTime(), bpm: s.beatsPerMinute });
        }
      }
      pageToken = page.pageToken || undefined;
    } while (pageToken);
    return samples;
  },
};
