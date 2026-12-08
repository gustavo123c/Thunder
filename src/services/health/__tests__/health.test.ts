import * as HealthKit from '@kingstinct/react-native-healthkit';
import * as HealthConnect from 'react-native-health-connect';

import { healthConnectAdapter } from '../health-connect';
import { healthKitAdapter } from '../healthkit';

jest.mock('@kingstinct/react-native-healthkit', () => ({
  isHealthDataAvailableAsync: jest.fn(async () => true),
  requestAuthorization: jest.fn(async () => true),
  saveWorkoutSample: jest.fn(async () => ({})),
  queryQuantitySamples: jest.fn(async () => []),
  WorkoutActivityType: { running: 37 },
}));

jest.mock('react-native-health-connect', () => ({
  ExerciseType: { RUNNING: 56 },
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  getSdkStatus: jest.fn(async () => 3),
  initialize: jest.fn(async () => true),
  requestPermission: jest.fn(async () => []),
  insertRecords: jest.fn(async () => []),
  readRecords: jest.fn(),
}));

const start = Date.UTC(2026, 11, 8, 10, 0, 0);
const workout = {
  clientId: 'c1',
  title: 'Corrida',
  startedAt: start,
  endedAt: start + 1_800_000,
  distanceM: 5000,
  caloriesKcal: 320,
};

describe('Apple Health', () => {
  it('asks to write workouts and read heart rate', async () => {
    await healthKitAdapter.requestPermissions();
    expect(HealthKit.requestAuthorization).toHaveBeenCalledWith({
      toShare: expect.arrayContaining(['HKWorkoutTypeIdentifier']),
      toRead: ['HKQuantityTypeIdentifierHeartRate'],
    });
  });

  it('saves a running workout with distance and energy', async () => {
    await healthKitAdapter.saveWorkout(workout);
    expect(HealthKit.saveWorkoutSample).toHaveBeenCalledWith(
      37,
      [],
      new Date(workout.startedAt),
      new Date(workout.endedAt),
      { distance: 5000, energyBurned: 320 },
      { HKExternalUUID: 'c1' },
    );
  });

  it('reads the heart rate of the run window in bpm', async () => {
    jest
      .mocked(HealthKit.queryQuantitySamples)
      .mockResolvedValueOnce([{ startDate: new Date(start + 5000), quantity: 141 }] as never);
    await expect(healthKitAdapter.readHeartRate(start, start + 60_000)).resolves.toEqual([
      { time: start + 5000, bpm: 141 },
    ]);
    expect(HealthKit.queryQuantitySamples).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierHeartRate',
      expect.objectContaining({
        unit: 'count/min',
        filter: { date: { startDate: new Date(start), endDate: new Date(start + 60_000) } },
      }),
    );
  });
});

describe('Health Connect', () => {
  it('is enabled when the exercise write permission is granted', async () => {
    jest
      .mocked(HealthConnect.requestPermission)
      .mockResolvedValueOnce([{ accessType: 'write', recordType: 'ExerciseSession' }]);
    await expect(healthConnectAdapter.requestPermissions()).resolves.toBe(true);
    jest.mocked(HealthConnect.requestPermission).mockResolvedValueOnce([]);
    await expect(healthConnectAdapter.requestPermissions()).resolves.toBe(false);
  });

  it('inserts session, distance and calories with stable client ids', async () => {
    await healthConnectAdapter.saveWorkout(workout);
    const records = jest.mocked(HealthConnect.insertRecords).mock.calls[0]![0];
    expect(records).toEqual([
      expect.objectContaining({
        recordType: 'ExerciseSession',
        exerciseType: 56,
        startTime: '2026-12-08T10:00:00.000Z',
        endTime: '2026-12-08T10:30:00.000Z',
        metadata: { clientRecordId: 'thunder-session-c1' },
      }),
      expect.objectContaining({
        recordType: 'Distance',
        distance: { value: 5000, unit: 'meters' },
        metadata: { clientRecordId: 'thunder-distance-c1' },
      }),
      expect.objectContaining({
        recordType: 'ActiveCaloriesBurned',
        energy: { value: 320, unit: 'kilocalories' },
      }),
    ]);
  });

  it('reads every page of heart-rate samples', async () => {
    jest
      .mocked(HealthConnect.readRecords)
      .mockResolvedValueOnce({
        records: [{ samples: [{ time: '2026-12-08T10:00:05.000Z', beatsPerMinute: 140 }] }],
        pageToken: 'next',
      } as never)
      .mockResolvedValueOnce({
        records: [{ samples: [{ time: '2026-12-08T10:00:10.000Z', beatsPerMinute: 142 }] }],
      } as never);
    await expect(healthConnectAdapter.readHeartRate(start, start + 60_000)).resolves.toEqual([
      { time: start + 5000, bpm: 140 },
      { time: start + 10_000, bpm: 142 },
    ]);
    expect(HealthConnect.readRecords).toHaveBeenLastCalledWith(
      'HeartRate',
      expect.objectContaining({ pageToken: 'next' }),
    );
  });
});
