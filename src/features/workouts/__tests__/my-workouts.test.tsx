import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { generateTrainingPlan, localIsoDate } from '@/domain/training/training-plan';
import { toRunSteps, workoutFromTemplate } from '@/domain/training/workout-model';
import { formatStepTarget } from '@/lib/format';

import { useActiveWorkoutStore } from '../active-workout.store';
import { fetchPlans } from '../api/plans.api';
import { fetchSavedWorkouts, upsertSavedWorkout } from '../api/saved-workouts.api';
import { fetchRecentWorkouts, saveWorkout } from '../api/workouts.api';
import { WorkoutBuilder } from '../components/WorkoutBuilder';
import { useTrainingOutbox } from '../store/training-outbox.store';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('../api/workouts.api', () => ({
  saveWorkout: jest.fn(),
  fetchRecentWorkouts: jest.fn(),
  deleteWorkout: jest.fn(),
  newWorkoutId: () => 'w-new',
}));
jest.mock('../api/plans.api', () => ({ fetchPlans: jest.fn(), updatePlan: jest.fn() }));
jest.mock('../api/saved-workouts.api', () => ({
  fetchSavedWorkouts: jest.fn(),
  upsertSavedWorkout: jest.fn(),
  deleteSavedWorkout: jest.fn(),
}));

let n = 0;
const id = () => `n${++n}`;
let queryClient: QueryClient;

async function renderBuilder() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        goal="improve_pace"
        pains={[]}
        recentPaceSPerKm={330}
      />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  jest.clearAllMocks();
  useTrainingOutbox.setState({ newPlans: {}, planPatches: {}, workouts: {} });
  useActiveWorkoutStore.setState({ active: null });
  jest.mocked(saveWorkout).mockResolvedValue(undefined);
  jest.mocked(fetchRecentWorkouts).mockResolvedValue([]);
  jest.mocked(fetchPlans).mockResolvedValue([]);
  jest.mocked(fetchSavedWorkouts).mockResolvedValue([]);
  jest.mocked(upsertSavedWorkout).mockResolvedValue(undefined);
});
afterEach(() => queryClient.clear());

it('lists my workouts and starts one with its own steps', async () => {
  const workout = { ...workoutFromTemplate('fartlek', id), title: 'Fartlek do parque' };
  jest
    .mocked(fetchSavedWorkouts)
    .mockResolvedValue([
      { id: workout.id, workout, favorite: true, updatedAt: '2026-12-06T10:00:00Z' },
    ]);
  const user = await renderBuilder();

  await user.press(screen.getByTestId('training-tab-mine'));
  await user.press(await screen.findByTestId(`my-workout-${workout.id}`));
  expect(screen.getByText('Fartlek do parque')).toBeOnTheScreen();
  expect(screen.getByText(/Repetir 8×/)).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Iniciar este treino' }));
  expect(router.navigate).toHaveBeenCalledWith('/record');
  expect(useActiveWorkoutStore.getState().active).toMatchObject({
    id: workout.id,
    title: 'Fartlek do parque',
    runSteps: toRunSteps(workout, formatStepTarget, 330),
  });
  expect(saveWorkout).not.toHaveBeenCalled();
});

it('saves a generated workout to my workouts', async () => {
  const user = await renderBuilder();
  await user.press(screen.getByTestId('suggestion-tempo'));
  await user.press(await screen.findByTestId('save-generated'));

  await waitFor(() => expect(upsertSavedWorkout).toHaveBeenCalled());
  const [, saved] = jest.mocked(upsertSavedWorkout).mock.calls[0]!;
  expect(saved.favorite).toBe(false);
  expect(saved.workout.sessionType).toBe('tempo');
  expect(saved.workout.nodes.length).toBeGreaterThan(1);
});

it('runs an edited plan session as written', async () => {
  const plan = generateTrainingPlan({
    goal: 'improve_pace',
    level: 'intermediate',
    weeks: 6,
    sessionsPerWeek: 3,
  });
  const steps = { ...workoutFromTemplate('intervals', id), title: 'Meus tiros' };
  plan.weeks[0]!.sessions[0] = { ...plan.weeks[0]!.sessions[0]!, workout: steps, edited: true };
  const start = new Date();
  start.setDate(start.getDate() - 1);
  jest.mocked(fetchPlans).mockResolvedValue([
    {
      id: 'p1',
      name: 'Plano',
      goal: 'improve_pace',
      startDate: localIsoDate(start),
      plan,
      original: null,
      completed: [],
      isActive: true,
      createdAt: '2026-12-01T10:00:00Z',
    },
  ]);
  const user = await renderBuilder();

  await user.press(await screen.findByTestId('plan-session'));
  expect(screen.getByText('Do seu plano')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Iniciar este treino' }));

  // No workout is generated: the written steps are followed and the session gets marked.
  expect(saveWorkout).not.toHaveBeenCalled();
  expect(useActiveWorkoutStore.getState().active).toMatchObject({
    title: 'Meus tiros',
    planSessionKey: '1-1',
    runSteps: toRunSteps(steps, formatStepTarget, 330),
  });
});
