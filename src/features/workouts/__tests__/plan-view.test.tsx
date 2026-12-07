import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@testing-library/react-native';

import { SESSION_GUIDE } from '@/domain/training/session-guide';

import { fetchPlan, setCompletedSessions } from '../api/plans.api';
import { PlanView } from '../components/PlanView';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/plans.api', () => ({
  fetchPlan: jest.fn(),
  setCompletedSessions: jest.fn(),
  createPlan: jest.fn(),
  deletePlan: jest.fn(),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});

beforeEach(() => {
  jest.mocked(fetchPlan).mockResolvedValue({
    id: 'p1',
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
  } as unknown as Awaited<ReturnType<typeof fetchPlan>>);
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
