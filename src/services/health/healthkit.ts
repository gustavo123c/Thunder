/** Apple Health (HealthKit) through @kingstinct/react-native-healthkit. iOS native builds only. */
import {
  isHealthDataAvailableAsync,
  queryQuantitySamples,
  requestAuthorization,
  saveWorkoutSample,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit';

import type { HealthAdapter } from './types';

const HEART_RATE = 'HKQuantityTypeIdentifierHeartRate';

export const healthKitAdapter: HealthAdapter = {
  platform: 'apple_health',

  isAvailable: () => isHealthDataAvailableAsync(),

  // iOS never tells an app whether reading was allowed: a denied read just returns no samples.
  requestPermissions: () =>
    requestAuthorization({
      toShare: [
        'HKWorkoutTypeIdentifier',
        'HKQuantityTypeIdentifierDistanceWalkingRunning',
        'HKQuantityTypeIdentifierActiveEnergyBurned',
      ],
      toRead: [HEART_RATE],
    }),

  async saveWorkout(workout) {
    await saveWorkoutSample(
      WorkoutActivityType.running,
      [],
      new Date(workout.startedAt),
      new Date(workout.endedAt),
      {
        distance: workout.distanceM,
        ...(workout.caloriesKcal ? { energyBurned: workout.caloriesKcal } : {}),
      },
      { HKExternalUUID: workout.clientId },
    );
  },

  async readHeartRate(startMs, endMs) {
    const samples = await queryQuantitySamples(HEART_RATE, {
      limit: 0,
      unit: 'count/min',
      ascending: true,
      filter: { date: { startDate: new Date(startMs), endDate: new Date(endMs) } },
    });
    return samples.map((s) => ({ time: new Date(s.startDate).getTime(), bpm: s.quantity }));
  },
};
