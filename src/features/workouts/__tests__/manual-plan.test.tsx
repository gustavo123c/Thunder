import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { NewPlan } from '../api/plans.api';
import { activatePlan, fetchPlans, insertPlan } from '../api/plans.api';
import { ManualPlanForm } from '../components/ManualPlanForm';
import { useTrainingOutbox } from '../store/training-outbox.store';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/plans.api', () => ({
  fetchPlans: jest.fn(),
  insertPlan: jest.fn(),
  activatePlan: jest.fn(),
  updatePlan: jest.fn(),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});

beforeEach(() => {
  useTrainingOutbox.setState({ newPlans: {}, planPatches: {}, workouts: {} });
  jest.mocked(fetchPlans).mockResolvedValue([]);
  jest.mocked(insertPlan).mockResolvedValue(undefined);
  jest.mocked(activatePlan).mockResolvedValue(undefined);
});
afterEach(() => {
  queryClient.clear();
  jest.clearAllMocks();
});

async function renderForm() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ManualPlanForm
        userId="u1"
        defaultGoal="complete_10k"
        defaultLevel="beginner"
        goalTitle={(goal) => goal}
      />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it('creates a plan of easy runs on the chosen days', async () => {
  const user = await renderForm();

  await user.press(screen.getByTestId('weekday-0')); // + Sunday (Tue/Thu/Sat by default)
  await user.press(screen.getByTestId('weeks-plus'));
  await user.press(screen.getByTestId('weeks-plus'));
  expect(screen.getByTestId('weeks-value')).toHaveTextContent('10 semanas');
  await user.press(screen.getByRole('button', { name: 'Criar plano' }));

  await waitFor(() => expect(insertPlan).toHaveBeenCalled());
  const sent = jest.mocked(insertPlan).mock.calls[0]![1] as NewPlan;
  expect(sent).toMatchObject({ name: 'Meu plano', goal: 'complete_10k', original: null });
  expect(sent.plan.weeks).toHaveLength(10);
  expect(sent.plan.weeks.every((w) => w.sessions.length === 4)).toBe(true);
  expect(sent.plan.weeks[0]!.sessions.every((s) => s.type === 'easy' && s.durationMin === 30)).toBe(
    true,
  );
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/plan', params: { id: sent.id } });
});

it('asks for a name and at least one day', async () => {
  const user = await renderForm();

  await user.clear(screen.getByDisplayValue('Meu plano'));
  for (const day of [2, 4, 6]) await user.press(screen.getByTestId(`weekday-${day}`));
  await user.press(screen.getByRole('button', { name: 'Criar plano' }));

  expect(screen.getByText('Dê um nome ao plano.')).toBeTruthy();
  expect(screen.getByText('Escolha pelo menos um dia.')).toBeTruthy();
  expect(insertPlan).not.toHaveBeenCalled();
});
