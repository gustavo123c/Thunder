import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { localIsoDate, type PlanSession, type TrainingPlan } from '@/domain/training/training-plan';
import { workoutFromTemplate } from '@/domain/training/workout-model';

import { fetchPlans } from '../api/plans.api';
import { fetchSavedWorkouts } from '../api/saved-workouts.api';
import { fetchRecentWorkouts, type SavedWorkout, saveWorkout } from '../api/workouts.api';
import { WorkoutBuilder } from '../components/WorkoutBuilder';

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

let queryClient: QueryClient;

/** An active plan that started `daysAgo` days ago with these sessions (one week). */
function mockPlan(sessions: PlanSession[], { daysAgo = 0, completed = [] as string[] } = {}) {
  const start = new Date();
  start.setDate(start.getDate() - daysAgo);
  const plan: TrainingPlan = {
    goal: 'improve_pace',
    level: 'intermediate',
    weeks: [{ week: 1, kind: 'build', sessions }],
  };
  jest.mocked(fetchPlans).mockResolvedValue([
    {
      id: 'p1',
      name: 'Plano',
      goal: 'improve_pace',
      startDate: localIsoDate(start),
      plan,
      original: plan,
      completed,
      isActive: true,
      createdAt: '2026-12-01T10:00:00Z',
    },
  ]);
}

async function renderTab(body?: React.ReactNode) {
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
        body={body}
      />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const generated = (i: number): SavedWorkout => ({
  id: `g${i}`,
  createdAt: '2026-12-01T10:00:00Z',
  generator: 'rules',
  plan: {
    title: `Treino ${i}`,
    summary: '',
    totalMinutes: 30,
    blocks: [],
    adaptations: [],
    safetyNotes: [],
    sessionType: 'easy',
  },
  painRegions: [],
  feedback: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(saveWorkout).mockResolvedValue(undefined);
  jest.mocked(fetchRecentWorkouts).mockResolvedValue([]);
  jest.mocked(fetchPlans).mockResolvedValue([]);
  jest.mocked(fetchSavedWorkouts).mockResolvedValue([]);
});
afterEach(() => queryClient.clear());

describe("today's highlight", () => {
  it("shows today's plan session with Iniciar and Detalhes", async () => {
    mockPlan([{ key: '1-1', dayOffset: 0, type: 'fartlek', durationMin: 30 }]);
    const user = await renderTab();

    const hero = await screen.findByTestId('today-hero');
    expect(within(hero).getByText('Hoje')).toBeOnTheScreen();
    expect(within(hero).getByText('Fartlek')).toBeOnTheScreen();
    expect(within(hero).getByText('30 min')).toBeOnTheScreen();
    expect(within(hero).getByTestId('plan-session')).toHaveTextContent(/Iniciar/);

    await user.press(within(hero).getByRole('button', { name: /Detalhes/ }));
    expect(await screen.findByTestId('session-guide')).toBeOnTheScreen();
  });

  it("shows the next session by weekday once today's is done", async () => {
    mockPlan(
      [
        { key: '1-1', dayOffset: 0, type: 'easy', durationMin: 30 },
        { key: '1-2', dayOffset: 3, type: 'tempo', durationMin: 45 },
      ],
      { completed: ['1-1'] },
    );
    await renderTab();

    const hero = await screen.findByTestId('today-hero');
    expect(within(hero).getByText(/^Próximo treino · \S+$/)).toBeOnTheScreen();
    expect(within(hero).getByText(/limiar/i)).toBeOnTheScreen();
    expect(within(hero).queryByText('Hoje')).not.toBeOnTheScreen();
  });

  it('says when today is a rest day and what comes next', async () => {
    mockPlan([{ key: '1-1', dayOffset: 2, type: 'long', durationMin: 60 }]);
    const user = await renderTab();

    expect(await screen.findByText('Hoje é descanso')).toBeOnTheScreen();
    expect(screen.getByText(/^Próximo: Longão · \S+$/)).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-session')).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: /Ver plano/ }));
    expect(router.push).toHaveBeenCalledWith('/plan');
  });

  it('says when the plan is over', async () => {
    mockPlan([{ key: '1-1', dayOffset: 0, type: 'easy', durationMin: 30 }], { daysAgo: 20 });
    const user = await renderTab();

    expect(await screen.findByText('Plano concluído')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: /Criar novo plano/ }));
    expect(router.push).toHaveBeenCalledWith('/plans');
  });

  it('without a plan highlights the first suggestion and offers a plan', async () => {
    const user = await renderTab();

    const hero = await screen.findByTestId('today-hero');
    expect(within(hero).getByText('Sugestão para hoje')).toBeOnTheScreen();
    expect(within(hero).getByTestId('suggestion-intervals')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: /Criar um plano até sua meta/ }));
    expect(router.push).toHaveBeenCalledWith('/plans');
  });
});

describe('tabs', () => {
  it('shows the Corpo tab with the body check-up the screen passes', async () => {
    const { Text } = jest.requireActual('react-native');
    const user = await renderTab(<Text>Mapa do corpo</Text>);
    await screen.findByTestId('today-hero');

    expect(screen.queryByText('Mapa do corpo')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('training-tab-body'));
    expect(screen.getByTestId('training-tab-body')).toBeSelected();
    expect(screen.getByText('Mapa do corpo')).toBeOnTheScreen();
  });

  it('has no Corpo tab without body content', async () => {
    await renderTab();
    await screen.findByTestId('today-hero');
    expect(screen.queryByTestId('training-tab-body')).not.toBeOnTheScreen();
  });

  it('starts on Sugestões and switches to Montar and Meus treinos', async () => {
    const user = await renderTab();
    await screen.findByTestId('today-hero');

    expect(screen.getByTestId('training-tab-suggestions')).toBeSelected();
    expect(screen.queryByRole('button', { name: 'Gerar treino' })).not.toBeOnTheScreen();

    await user.press(screen.getByTestId('training-tab-build'));
    expect(screen.getByRole('button', { name: 'Gerar treino' })).toBeOnTheScreen();
    // Nine session types as a grid of chips; the chosen one is checked.
    expect(screen.getAllByRole('radio', { checked: false }).length).toBeGreaterThanOrEqual(8);
    expect(screen.getByTestId('type-intervals')).toBeChecked();
    expect(screen.getByTestId('write-workout')).toBeOnTheScreen();

    await user.press(screen.getByTestId('training-tab-mine'));
    expect(screen.getByText('Salvos')).toBeOnTheScreen();
    expect(screen.getByTestId('create-workout')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Gerar treino' })).not.toBeOnTheScreen();
  });

  it('keeps the alternatives closed when a plan is active, without the highlighted type', async () => {
    mockPlan([{ key: '1-1', dayOffset: 0, type: 'intervals', durationMin: 45 }]);
    const user = await renderTab();
    await screen.findByText('Hoje');

    expect(screen.getByText('Alternativas para hoje')).toBeOnTheScreen();
    expect(screen.queryByTestId(/^suggestion-/)).not.toBeOnTheScreen();

    await user.press(screen.getByTestId('alternatives-toggle'));
    const rows = screen.getAllByTestId(/^suggestion-/);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(3);
    expect(screen.queryByTestId('suggestion-intervals')).not.toBeOnTheScreen();
  });

  it('lists the other suggestions open when there is no plan', async () => {
    await renderTab();
    await screen.findByTestId('today-hero');
    expect(screen.getByText('Outras sugestões')).toBeOnTheScreen();
    // The highlighted suggestion is not repeated in the list.
    expect(screen.getAllByTestId('suggestion-intervals')).toHaveLength(1);
    expect(screen.getByTestId('suggestion-hills')).toBeOnTheScreen();
  });
});

describe('Meus treinos', () => {
  it('joins saved workouts and the last five generated ones', async () => {
    const workout = {
      ...workoutFromTemplate('fartlek', () => `n${Math.random()}`),
      title: 'Meu fartlek',
    };
    jest
      .mocked(fetchSavedWorkouts)
      .mockResolvedValue([
        { id: workout.id, workout, favorite: true, updatedAt: '2026-12-06T10:00:00Z' },
      ]);
    jest
      .mocked(fetchRecentWorkouts)
      .mockResolvedValue(Array.from({ length: 7 }, (_, i) => generated(i)));
    const user = await renderTab();

    await user.press(screen.getByTestId('training-tab-mine'));
    expect(await screen.findByTestId(`my-workout-${workout.id}`)).toBeOnTheScreen();
    expect(screen.getByText('Recentes')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^recent-workout-/)).toHaveLength(5);

    await user.press(screen.getByRole('button', { name: 'Ver todos (7)' }));
    expect(screen.getAllByTestId(/^recent-workout-/)).toHaveLength(7);

    // A recent workout opens its sheet, where it can also be deleted.
    await user.press(screen.getByTestId('recent-workout-g2'));
    expect(await screen.findByTestId('delete-generated')).toBeOnTheScreen();
  });
});
