import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import { SESSION_GUIDE } from '@/domain/training/session-guide';
import type { TrainingPlan } from '@/domain/training/training-plan';
import { workoutFromTemplate } from '@/domain/training/workout-model';

import { fetchPlans, setCompletedSessions, updatePlan } from '../api/plans.api';
import { PlanView } from '../components/PlanView';
import { PLAN_EDIT_HINT_TIMES, usePlanEditHintStore } from '../store/plan-edit-hint.store';
import { useTrainingOutbox } from '../store/training-outbox.store';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  // Renders the header button inline so tests can press it.
  Stack: {
    Screen: ({ options }: { options?: { headerRight?: () => unknown } }) =>
      options?.headerRight?.() ?? null,
  },
}));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/plans.api', () => ({
  fetchPlans: jest.fn(),
  setCompletedSessions: jest.fn(),
  updatePlan: jest.fn(),
  deletePlan: jest.fn(),
  activatePlan: jest.fn(),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});

beforeEach(() => {
  jest.mocked(fetchPlans).mockResolvedValue([
    {
      id: 'p1',
      name: null,
      goal: 'complete_5k',
      isActive: true,
      original: null,
      createdAt: '2026-12-07T10:00:00Z',
      startDate: '2026-12-07',
      completed: [],
      plan: {
        weeks: [
          {
            week: 1,
            kind: 'build',
            sessions: [
              { key: '1-1', dayOffset: 0, type: 'easy', durationMin: 30 },
              { key: '1-2', dayOffset: 2, type: 'fartlek', durationMin: 30 },
            ],
          },
        ],
      },
    },
  ] as unknown as Awaited<ReturnType<typeof fetchPlans>>);
  jest.mocked(setCompletedSessions).mockResolvedValue(undefined);
});

afterEach(() => {
  queryClient.clear();
  jest.clearAllMocks();
});

it('opens the beginner explanation from the chevron, without marking the session', async () => {
  await render(
    <QueryClientProvider client={queryClient}>
      <PlanView userId="u1" goalTitle="Correr 5 km" />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();

  await user.press(await screen.findByTestId('guide-1-2'));

  expect(await screen.findByTestId('session-guide')).toBeTruthy();
  expect(screen.getByText(SESSION_GUIDE.fartlek.what)).toBeTruthy();
  expect(screen.getByText('Como fazer')).toBeTruthy();
  expect(screen.getByText(SESSION_GUIDE.fartlek.tip)).toBeTruthy();
  expect(setCompletedSessions).not.toHaveBeenCalled();
});

describe('editing the plan', () => {
  const week = (sessions: unknown[]) => ({
    weeks: [{ week: 1, kind: 'build', sessions }],
  });
  const base = [
    { key: '1-1', dayOffset: 0, type: 'easy', durationMin: 30 },
    { key: '1-2', dayOffset: 2, type: 'fartlek', durationMin: 30 },
  ];

  function serve(plan: unknown, original: unknown = null) {
    jest.mocked(fetchPlans).mockResolvedValue([
      {
        id: 'p1',
        name: 'Rumo aos 5 km',
        goal: 'complete_5k',
        isActive: true,
        original,
        createdAt: '2026-12-07T10:00:00Z',
        startDate: '2026-12-07',
        completed: [],
        plan,
      },
    ] as unknown as Awaited<ReturnType<typeof fetchPlans>>);
  }

  async function open() {
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanView userId="u1" goalTitle="Correr 5 km" />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.press(await screen.findByTestId('plan-edit-toggle'));
    return user;
  }

  const sentPlan = () =>
    (jest.mocked(updatePlan).mock.calls.at(-1)?.[1] as { plan: TrainingPlan }).plan;

  beforeEach(() => {
    useTrainingOutbox.setState({ newPlans: {}, planPatches: {}, workouts: {} });
    jest.mocked(updatePlan).mockResolvedValue(undefined);
  });

  it('removes a session only after confirming', async () => {
    serve(week(base));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const user = await open();

    await user.press(screen.getByTestId('session-1-2'));
    await user.press(await screen.findByTestId('session-remove'));
    expect(updatePlan).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0]![2] as AlertButton[];
    await act(async () => buttons.find((b) => b.text === 'Remover')?.onPress?.());
    await waitFor(() => expect(updatePlan).toHaveBeenCalled());
    expect(sentPlan().weeks[0]!.sessions.map((s) => s.key)).toEqual(['1-1']);
    alert.mockRestore();
  });

  it('adds a session to a week with simple defaults', async () => {
    // "First free day" skips days already past: pin today to the plan's first week.
    jest.useFakeTimers({ now: new Date('2026-12-07T12:00:00'), advanceTimers: true });
    serve(week(base));
    const user = await open();

    await user.press(screen.getByTestId('add-session-1'));
    await user.press(await screen.findByTestId('add-type-long'));
    await user.press(screen.getByTestId('add-session-confirm'));

    await waitFor(() => expect(updatePlan).toHaveBeenCalled());
    const added = sentPlan().weeks[0]!.sessions.find((s) => s.key === 'u1');
    // The first free day of the week (day 1), marked as edited.
    expect(added).toMatchObject({ type: 'long', durationMin: 30, dayOffset: 1, edited: true });
    expect(await screen.findByTestId('edited-u1')).toBeTruthy();
    jest.useRealTimers();
  });

  it('reorders a week with the screen reader actions', async () => {
    serve(week(base));
    await open();

    await fireEvent(screen.getByTestId('drag-0'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveDown' },
    });

    await waitFor(() => expect(updatePlan).toHaveBeenCalled());
    // The sessions swap; the days stay where they were.
    expect(sentPlan().weeks[0]!.sessions).toEqual([
      expect.objectContaining({ key: '1-2', dayOffset: 0, edited: true }),
      expect.objectContaining({ key: '1-1', dayOffset: 2, edited: true }),
    ]);
  });

  it('tags edited sessions and restores the original plan', async () => {
    const edited = [base[0], { ...base[1], dayOffset: 4, edited: true }];
    serve(week(edited), week(base));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanView userId="u1" goalTitle="Correr 5 km" />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();

    expect(await screen.findByTestId('edited-1-2')).toBeTruthy();
    expect(screen.queryByTestId('edited-1-1')).toBeNull();
    await user.press(screen.getByTestId('plan-restore'));
    const buttons = alert.mock.calls[0]![2] as AlertButton[];
    await act(async () => buttons.find((b) => b.text === 'Restaurar')?.onPress?.());

    await waitFor(() => expect(updatePlan).toHaveBeenCalled());
    expect(sentPlan().weeks).toEqual(week(base).weeks);
    await waitFor(() => expect(screen.queryByTestId('edited-1-2')).toBeNull());
    alert.mockRestore();
  });

  it('tags sessions lightened by an accepted suggestion as "Ajustado"', async () => {
    serve(week([base[0], { ...base[1], type: 'easy', adjusted: true }]), week(base));
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanView userId="u1" goalTitle="Correr 5 km" />
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId('adjusted-1-2')).toBeTruthy();
    expect(screen.getByText('Ajustado')).toBeTruthy();
    expect(screen.queryByTestId('edited-1-2')).toBeNull();
    // Restoring the original plan undoes the adjustment too.
    expect(screen.getByTestId('plan-restore')).toBeTruthy();
  });

  it('explains a session with written steps from its own steps', async () => {
    const workout = workoutFromTemplate('intervals', () => `id-${Math.random()}`);
    serve(week([base[0], { ...base[1], type: 'intervals', workout, edited: true }]));
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanView userId="u1" goalTitle="Correr 5 km" />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();

    await user.press(await screen.findByTestId('guide-1-2'));
    expect(await screen.findByTestId('workout-summary')).toBeTruthy();
    expect(screen.getByText(/faça 6 tiros de 400 m/)).toBeTruthy();
    // The standard explanation of the session type follows.
    expect(screen.getByText(SESSION_GUIDE.intervals.what)).toBeTruthy();
  });
});

describe('reading the plan', () => {
  /** Local yyyy-mm-dd, `days` before today. */
  function daysAgo(days: number) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // Started a week ago: week 1 is done, today is the first session of week 2.
  beforeEach(() => {
    jest.mocked(fetchPlans).mockResolvedValue([
      {
        id: 'p1',
        name: 'Rumo aos 5 km',
        goal: 'complete_5k',
        isActive: true,
        original: null,
        createdAt: '2026-12-01T10:00:00Z',
        startDate: daysAgo(7),
        completed: ['1-1', '1-2'],
        plan: {
          weeks: [
            {
              week: 1,
              kind: 'build',
              sessions: [
                { key: '1-1', dayOffset: 0, type: 'easy', durationMin: 30 },
                { key: '1-2', dayOffset: 2, type: 'fartlek', durationMin: 30 },
              ],
            },
            {
              week: 2,
              kind: 'build',
              sessions: [
                { key: '2-1', dayOffset: 7, type: 'easy', durationMin: 30 },
                { key: '2-2', dayOffset: 9, type: 'long', durationMin: 45 },
              ],
            },
            {
              week: 3,
              kind: 'recovery',
              sessions: [{ key: '3-1', dayOffset: 14, type: 'easy', durationMin: 30 }],
            },
          ],
        },
      },
    ] as unknown as Awaited<ReturnType<typeof fetchPlans>>);
    usePlanEditHintStore.setState({ seen: 0 });
  });

  async function show() {
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanView userId="u1" goalTitle="Correr 5 km" />
      </QueryClientProvider>,
    );
    await screen.findByTestId('week-2');
    return userEvent.setup();
  }

  it('opens only the current week and sums up the others', async () => {
    const user = await show();

    expect(screen.getByTestId('session-2-1')).toBeTruthy();
    expect(screen.queryByTestId('session-1-1')).toBeNull();
    expect(screen.queryByTestId('session-3-1')).toBeNull();
    expect(screen.getByTestId('week-1')).toHaveTextContent(/2 treinos\s*·\s*1h/);
    expect(screen.getByTestId('week-3')).toHaveTextContent(/1 treino\s*·\s*30 min/);
    expect(screen.getByTestId('week-1').props.accessibilityLabel).toMatch(/concluída/);
    expect(screen.getByTestId('week-2').props.accessibilityLabel).not.toMatch(/concluída/);

    await user.press(screen.getByTestId('week-1'));
    expect(await screen.findByTestId('session-1-1')).toBeTruthy();
    // Done sessions carry one ✓, no strike-through.
    expect(screen.getByTestId('done-1-1')).toBeTruthy();
    expect(screen.queryByTestId('done-2-1')).toBeNull();

    await user.press(screen.getByTestId('week-2'));
    await waitFor(() => expect(screen.queryByTestId('session-2-1')).toBeNull());
  });

  it('marks the session to do next', async () => {
    await show();
    const next = screen.getByTestId('plan-next-session');
    expect(next).toHaveTextContent(/Hoje/);
    expect(screen.getByTestId('session-2-1').props.accessibilityLabel).toMatch(/hoje/);
    expect(screen.getAllByTestId('plan-next-session')).toHaveLength(1);
  });

  it('marks a session done from its sheet', async () => {
    const user = await show();

    await user.press(screen.getByTestId('session-2-1'));
    expect(await screen.findByTestId('session-guide')).toBeTruthy();
    await user.press(screen.getByTestId('session-toggle-done'));

    await waitFor(() =>
      expect(setCompletedSessions).toHaveBeenCalledWith('p1', ['1-1', '1-2', '2-1']),
    );
    await waitFor(() => expect(screen.queryByTestId('session-guide')).toBeNull());
  });

  it('shows the edit tip only the first times', async () => {
    const user = await show();
    await user.press(screen.getByTestId('plan-edit-toggle'));
    expect(screen.getByTestId('plan-edit-hint')).toBeTruthy();
    expect(usePlanEditHintStore.getState().seen).toBe(1);
    // Edit mode: a grey "Adicionar treino" link under the open week.
    expect(screen.getByTestId('add-session-2')).toBeTruthy();
  });

  it('hides the edit tip once it was seen enough', async () => {
    usePlanEditHintStore.setState({ seen: PLAN_EDIT_HINT_TIMES });
    const user = await show();
    await user.press(screen.getByTestId('plan-edit-toggle'));
    expect(screen.queryByTestId('plan-edit-hint')).toBeNull();
  });
});
