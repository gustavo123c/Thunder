import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import FinishedRunScreen from '@/app/run/finished';
import { useFinishedRunStore } from '@/features/run-tracking/store/finished-run.store';
import { useShareCardStore } from '@/features/share';
import { useActiveWorkoutStore } from '@/features/workouts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Redirect: () => null,
}));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('@/features/auth', () => ({ useUserId: () => 'u1' }));
jest.mock('@/features/profile', () => ({ useProfile: () => ({ data: undefined }) }));
jest.mock('@/features/run-tracking', () => ({
  useFinishedRunStore: jest.requireActual('@/features/run-tracking/store/finished-run.store')
    .useFinishedRunStore,
}));
jest.mock('@/features/workouts', () => {
  const store = jest.requireActual('@/features/workouts/active-workout.store');
  return {
    ...store,
    useCompletePlanSession: () => ({ mutate: jest.fn() }),
    WorkoutCheckIn: () => null,
  };
});
// The summary itself is tested in the progress feature; here only what the screen wires.
jest.mock('@/features/progress', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  function MockCelebration({
    primaryAction,
    onBadges,
  }: {
    primaryAction: React.ReactNode;
    onBadges: (badges: string[]) => void;
  }) {
    useEffect(() => onBadges(['Novo recorde nos 5 km · 24:54']), [onBadges]);
    return <RN.View>{primaryAction}</RN.View>;
  }
  return { RunCelebration: MockCelebration };
});

beforeEach(() => {
  useFinishedRunStore.getState().set({
    localId: 'local-1',
    title: 'Corrida',
    summary: {
      startedAt: Date.UTC(2026, 11, 5, 9, 30),
      distanceM: 5020,
      movingTimeS: 1500,
    } as never,
    route: [
      [-46.65, -23.56],
      [-46.64, -23.55],
    ],
    upload: 'uploading',
    runId: null,
  });
  useActiveWorkoutStore.getState().start({
    id: 'w1',
    title: 'Intervalado',
    forPain: false,
    runSteps: [
      {
        kind: 'work',
        name: 'Tiro',
        rep: { index: 1, count: 6 },
        goal: { type: 'distance', meters: 400 },
        estimateS: 100,
      },
    ],
  });
});

afterEach(() => {
  useFinishedRunStore.getState().clear();
  useActiveWorkoutStore.getState().clear();
  useShareCardStore.getState().clear();
  jest.clearAllMocks();
});

it('opens the share composer with the run, the workout and its records', async () => {
  await render(<FinishedRunScreen />);
  await fireEvent.press(screen.getByLabelText('Compartilhar'));

  expect(router.push).toHaveBeenCalledWith('/share');
  expect(useShareCardStore.getState().card).toEqual({
    startedAt: '2026-12-05T09:30:00.000Z',
    distanceM: 5020,
    movingTimeS: 1500,
    route: [
      [-46.65, -23.56],
      [-46.64, -23.55],
    ],
    workoutLabel: '6× 400 m',
    badges: ['Novo recorde nos 5 km · 24:54'],
  });
});
