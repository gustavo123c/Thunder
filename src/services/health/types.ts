import type { HeartRateSample } from '@/domain/health/heart-rate';

export type HealthPlatform = 'apple_health' | 'health_connect';

/** A finished run as it goes to the health app. */
export type HealthWorkout = {
  /** The run's client id: keeps the record unique in the health app. */
  clientId: string;
  title: string;
  /** Epoch milliseconds. */
  startedAt: number;
  endedAt: number;
  distanceM: number;
  caloriesKcal: number | null;
};

export type HealthAdapter = {
  platform: HealthPlatform;
  /** The health app exists on this device (Health Connect may need an install/update). */
  isAvailable(): Promise<boolean>;
  /** Asks to write workouts and read heart rate. False when the runner says no. */
  requestPermissions(): Promise<boolean>;
  saveWorkout(workout: HealthWorkout): Promise<void>;
  readHeartRate(startMs: number, endMs: number): Promise<HeartRateSample[]>;
};
