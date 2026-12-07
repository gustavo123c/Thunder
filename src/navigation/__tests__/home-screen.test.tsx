import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import HomeScreen from '@/app/(tabs)/home';
import { fetchActivity } from '@/features/progress/api/activity.api';
import { fetchProfile } from '@/features/profile/api/profile.api';
import { fetchUserRuns } from '@/features/run-history/api/runs.api';
import { fetchMyGroups } from '@/features/social/api/groups.api';
import { fetchFeed } from '@/features/social/api/social.api';
import { fetchPlans } from '@/features/workouts/api/plans.api';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/components/map/RouteMap', () => ({ RouteMap: () => null }));
jest.mock('@/features/auth', () => ({ useUserId: () => 'u1' }));
jest.mock('@/features/run-tracking', () => ({ PendingRunsBanner: () => null }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('@/features/profile/api/profile.api', () => ({ fetchProfile: jest.fn() }));
jest.mock('@/features/progress/api/activity.api', () => ({ fetchActivity: jest.fn() }));
jest.mock('@/features/workouts/api/plans.api', () => ({ fetchPlans: jest.fn() }));
jest.mock('@/features/run-history/api/runs.api', () => ({
  ...jest.requireActual('@/features/run-history/api/runs.api'),
  fetchUserRuns: jest.fn(),
}));
jest.mock('@/features/social/api/social.api', () => ({
  ...jest.requireActual('@/features/social/api/social.api'),
  fetchFeed: jest.fn(),
}));
jest.mock('@/features/social/api/groups.api', () => ({ fetchMyGroups: jest.fn() }));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});

function renderHome() {
  return render(
    <QueryClientProvider client={queryClient}>
      <HomeScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.mocked(fetchProfile).mockResolvedValue({
    id: 'u1',
    username: 'ana',
    fullName: 'Ana Souza',
    avatarUrl: null,
    level: 'beginner',
    weightKg: null,
    heightCm: null,
    birthDate: null,
    mainGoal: null,
    goalTargetPaceSPerKm: null,
    onboardedAt: '2026-11-25T10:00:00Z',
    sex: null,
    healthConsentAt: null,
  });
  jest.mocked(fetchPlans).mockResolvedValue([]);
  jest
    .mocked(fetchActivity)
    .mockResolvedValue([
      { startedAt: new Date().toISOString(), distanceM: 5200, movingTimeS: 1800 },
    ] as Awaited<ReturnType<typeof fetchActivity>>);
  jest.mocked(fetchUserRuns).mockResolvedValue([]);
  jest.mocked(fetchFeed).mockResolvedValue([]);
  jest.mocked(fetchMyGroups).mockResolvedValue([]);
});

afterEach(() => {
  queryClient.clear();
  jest.clearAllMocks();
});

it('greets the runner and shows the plan, the week, the first-run call and the community', async () => {
  await renderHome();

  expect(await screen.findByText(/, Ana$/)).toBeTruthy();
  expect(await screen.findByText('Criar um plano até sua meta')).toBeTruthy();
  expect(await screen.findByLabelText(/^1 de 7 dias com corrida, 5,2 km$/)).toBeTruthy();
  expect(await screen.findByText('Crie um grupo ou entre com um código.')).toBeTruthy();

  const user = userEvent.setup();
  await user.press(await screen.findByText('Começar a correr'));
  expect(router.navigate).toHaveBeenCalledWith('/record');

  await user.press(screen.getByLabelText('Ver feed da comunidade'));
  expect(router.push).toHaveBeenCalledWith('/community');
});
