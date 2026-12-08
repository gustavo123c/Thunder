import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { localIsoDate, type TrainingPlan } from '@/domain/training/training-plan';

import { fetchPlans, type SavedPlan, updatePlan } from '../api/plans.api';
import { fetchRecentFeedback } from '../api/run-feedback.api';
import { usePlanSuggestionStore } from '../store/plan-suggestion.store';
import { useTrainingOutbox } from '../store/training-outbox.store';
import { PlanSuggestionCard } from '../suggestions/PlanSuggestionCard';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/plans.api', () => ({
  fetchPlans: jest.fn(),
  updatePlan: jest.fn(),
  insertPlan: jest.fn(),
  setCompletedSessions: jest.fn(),
  deletePlan: jest.fn(),
  activatePlan: jest.fn(),
}));
jest.mock('../api/run-feedback.api', () => ({ fetchRecentFeedback: jest.fn() }));

// Today is day 7 of the plan: week 1 (days 1 and 3) is behind, week 2 is the next 7 days.
const start = new Date();
start.setDate(start.getDate() - 7);
const plan: TrainingPlan = {
  goal: 'complete_10k',
  level: 'intermediate',
  weeks: [
    {
      week: 1,
      kind: 'build',
      sessions: [
        { key: '1-1', dayOffset: 1, type: 'fartlek', durationMin: 45 },
        { key: '1-2', dayOffset: 3, type: 'easy', durationMin: 30 },
      ],
    },
    {
      week: 2,
      kind: 'build',
      sessions: [
        { key: '2-1', dayOffset: 8, type: 'intervals', durationMin: 45 },
        { key: '2-2', dayOffset: 10, type: 'easy', durationMin: 30, edited: true },
        { key: '2-3', dayOffset: 12, type: 'long', durationMin: 60 },
      ],
    },
  ],
};

function savedPlan(completed: string[]): SavedPlan[] {
  return [
    {
      id: 'p1',
      name: 'Rumo aos 10 km',
      goal: 'complete_10k',
      startDate: localIsoDate(start),
      plan,
      original: plan,
      completed,
      isActive: true,
      createdAt: start.toISOString(),
    },
  ];
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

beforeEach(() => {
  usePlanSuggestionStore.setState({ snoozedUntil: {} });
  useTrainingOutbox.setState({ newPlans: {}, planPatches: {}, workouts: {} });
  jest.mocked(fetchPlans).mockResolvedValue(savedPlan([]));
  jest.mocked(updatePlan).mockResolvedValue(undefined);
  jest.mocked(fetchRecentFeedback).mockResolvedValue([]);
});

afterEach(() => {
  queryClient.clear();
  jest.clearAllMocks();
});

describe('PlanSuggestionCard', () => {
  it('shows the missed sessions and each change before → after', async () => {
    await render(<PlanSuggestionCard userId="u1" healthAllowed={false} />, { wrapper });
    expect(await screen.findByText('Sugerimos aliviar esta semana')).toBeTruthy();
    expect(screen.getByText('Faltaram 2 treinos nos últimos 7 dias.')).toBeTruthy();
    expect(screen.getByTestId('suggestion-change-2-1')).toBeTruthy();
    expect(screen.getByTestId('suggestion-change-2-3')).toBeTruthy();
    // Edited by the runner: never touched.
    expect(screen.queryByTestId('suggestion-change-2-2')).toBeNull();
    expect(screen.getByText('Treino de tiros · 45 min')).toBeTruthy();
    expect(screen.getByText('Treino de tiros · 30 min')).toBeTruthy();
  });

  it('applies the changes as a plan edit only when accepted', async () => {
    await render(<PlanSuggestionCard userId="u1" healthAllowed={false} />, { wrapper });
    await screen.findByTestId('plan-suggestion');
    expect(updatePlan).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('suggestion-accept'));
    await waitFor(() => expect(updatePlan).toHaveBeenCalledTimes(1));
    const [planId, patch] = jest.mocked(updatePlan).mock.calls[0]!;
    expect(planId).toBe('p1');
    const week2 = patch.plan!.weeks[1]!.sessions;
    expect(week2.find((s) => s.key === '2-1')).toMatchObject({ durationMin: 30, adjusted: true });
    expect(week2.find((s) => s.key === '2-2')).toEqual(plan.weeks[1]!.sessions[1]);
    expect(week2.find((s) => s.key === '2-3')).toMatchObject({ durationMin: 45, adjusted: true });
    expect(screen.queryByTestId('plan-suggestion')).toBeNull();
  });

  it('hides for a week when ignored, without changing the plan', async () => {
    await render(<PlanSuggestionCard userId="u1" healthAllowed={false} />, { wrapper });
    await fireEvent.press(await screen.findByTestId('suggestion-ignore'));
    expect(screen.queryByTestId('plan-suggestion')).toBeNull();
    expect(updatePlan).not.toHaveBeenCalled();
    expect(usePlanSuggestionStore.getState().snoozedUntil.p1).toBeDefined();
  });

  it('uses pains and feedback only with health consent', async () => {
    jest.mocked(fetchPlans).mockResolvedValue(savedPlan(['1-1', '1-2']));
    const knee = { region: 'knee' as const, side: 'left' as const, intensity: 6 };

    const view = await render(
      <PlanSuggestionCard userId="u1" pains={[knee]} healthAllowed={false} />,
      { wrapper },
    );
    await waitFor(() => expect(fetchPlans).toHaveBeenCalled());
    expect(screen.queryByTestId('plan-suggestion')).toBeNull();
    expect(fetchRecentFeedback).not.toHaveBeenCalled();
    await view.unmount();

    await render(<PlanSuggestionCard userId="u1" pains={[knee]} healthAllowed />, { wrapper });
    expect(await screen.findByText('Você marcou dor no joelho esquerdo.')).toBeTruthy();
    expect(fetchRecentFeedback).toHaveBeenCalledWith('u1', expect.any(String));
    // Pain: the intervals session becomes an easy run.
    expect(screen.getByText('Rodagem · 45 min')).toBeTruthy();
  });

  it('reads tiredness from recent post-run feedback', async () => {
    jest.mocked(fetchPlans).mockResolvedValue(savedPlan(['1-1', '1-2']));
    jest
      .mocked(fetchRecentFeedback)
      .mockResolvedValue([
        { createdAt: new Date().toISOString(), issues: ['breath'], nextPreference: 'lighter' },
      ]);
    await render(<PlanSuggestionCard userId="u1" healthAllowed />, { wrapper });
    expect(await screen.findByText('Seus últimos treinos pareceram pesados.')).toBeTruthy();
  });

  it('shows nothing when training goes as planned', async () => {
    jest.mocked(fetchPlans).mockResolvedValue(savedPlan(['1-1', '1-2']));
    await render(<PlanSuggestionCard userId="u1" healthAllowed />, { wrapper });
    await waitFor(() => expect(fetchRecentFeedback).toHaveBeenCalled());
    expect(screen.queryByTestId('plan-suggestion')).toBeNull();
  });
});
