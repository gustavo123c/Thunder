import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';

import { PainHistoryView, PainMapSection, PainStatusRow } from '@/features/health';
import {
  fetchOpenPains,
  fetchPainHistory,
  resolvePain,
  setPain,
} from '@/features/health/api/pain.api';

import { useActiveWorkoutStore } from '../active-workout.store';
import {
  fetchRecentWorkouts,
  saveWorkout,
  saveWorkoutFeedback,
  type SavedWorkout,
  deleteWorkout,
} from '../api/workouts.api';
import { fetchPlans } from '../api/plans.api';
import { fetchSavedWorkouts } from '../api/saved-workouts.api';
import { WorkoutBuilder } from '../components/WorkoutBuilder';
import { generateTrainingPlan, localIsoDate } from '@/domain/training/training-plan';
import { WorkoutCheckIn } from '../components/WorkoutCheckIn';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('../api/workouts.api', () => ({
  saveWorkout: jest.fn(),
  fetchRecentWorkouts: jest.fn(),
  deleteWorkout: jest.fn(),
  saveWorkoutFeedback: jest.fn(),
  newWorkoutId: () => 'w-new',
}));
jest.mock('../api/plans.api', () => ({
  fetchPlans: jest.fn(),
  deletePlan: jest.fn(),
  setCompletedSessions: jest.fn(),
}));
jest.mock('../api/saved-workouts.api', () => ({
  fetchSavedWorkouts: jest.fn(),
  upsertSavedWorkout: jest.fn(),
  deleteSavedWorkout: jest.fn(),
}));
jest.mock('@/features/health/api/pain.api', () => ({
  fetchOpenPains: jest.fn(),
  fetchPainHistory: jest.fn(),
  setPain: jest.fn(),
  resolvePain: jest.fn(),
}));

let queryClient: QueryClient;

async function renderWithQuery(node: React.ReactElement) {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  await render(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(saveWorkout).mockResolvedValue(undefined);
  jest.mocked(fetchRecentWorkouts).mockResolvedValue([]);
  jest.mocked(fetchPainHistory).mockResolvedValue([]);
  jest.mocked(fetchPlans).mockResolvedValue([]);
  jest.mocked(fetchSavedWorkouts).mockResolvedValue([]);
});
afterEach(() => queryClient.clear());

describe('WorkoutBuilder', () => {
  it('generates a structured running workout and saves it', async () => {
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder userId="u1" defaultLevel="beginner" pains={[]} recentPaceSPerKm={390} />,
    );

    await user.press(screen.getByTestId('training-tab-build'));
    await user.press(screen.getByRole('radio', { name: 'Tiros' }));
    await user.press(screen.getByRole('radio', { name: '30 min' }));
    await user.press(screen.getByRole('button', { name: 'Gerar treino' }));

    expect(await screen.findByTestId('workout-plan')).toBeOnTheScreen();
    // The context line moved from the top of the tab to the sheet.
    expect(screen.getByTestId('workout-context')).toHaveTextContent(
      /Ritmo de referência 6'30" \/km/,
    );
    expect(screen.getAllByText('Tiros de 200 m').length).toBeGreaterThan(0);
    expect(screen.getByText('Aquecimento')).toBeOnTheScreen();
    expect(screen.getByText('Desaquecimento')).toBeOnTheScreen();
    expect(screen.getByText('Esforço 8–9/10')).toBeOnTheScreen();
    // Instructions and paces live in the step's detail sheet.
    // 6:30 /km - 55 s = 5:35 /km → 200 m in ≈ 1:05
    expect(screen.queryByText(/por tiro/)).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Detalhes: Tiros de 200 m' }));
    expect(screen.getByText(/5'35" \/km · ≈ 1:05 por tiro/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.getAllByLabelText('Aviso importante sobre sua saúde').length).toBeGreaterThan(0);
    expect(saveWorkout).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ type: 'intervals', durationMin: 30, level: 'beginner' }),
      expect.objectContaining({ title: 'Tiros de 200 m', sessionType: 'intervals' }),
      'w-new',
    );

    await user.press(screen.getByRole('button', { name: 'Iniciar este treino' }));
    expect(router.navigate).toHaveBeenCalledWith('/record');
    expect(useActiveWorkoutStore.getState().active).toMatchObject({
      id: 'w-new',
      title: 'Tiros de 200 m',
      forPain: false,
    });

    await user.press(screen.getByRole('button', { name: 'Montar outro treino' }));
    expect(screen.getByRole('button', { name: 'Gerar treino' })).toBeOnTheScreen();
  });

  it('suggests sessions for the profile goal and generates one on tap', async () => {
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        goal="improve_pace"
        pains={[]}
        recentPaceSPerKm={330}
      />,
    );

    // The first suggestion is the highlight; the others are listed once (no repeat).
    expect(await screen.findByText('Sugestão para hoje')).toBeOnTheScreen();
    expect(screen.getAllByTestId('suggestion-intervals')).toHaveLength(1);
    expect(screen.getByTestId('suggestion-hills')).toBeOnTheScreen();

    await user.press(screen.getByTestId('suggestion-tempo'));
    expect(await screen.findByTestId('workout-plan')).toBeOnTheScreen();
    // The one-line reason of the list is shown in full on the sheet.
    expect(screen.getByTestId('workout-reason')).toHaveTextContent(/limiar/i);
    expect(saveWorkout).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ type: 'tempo', durationMin: 45, level: 'intermediate' }),
      expect.objectContaining({ sessionType: 'tempo' }),
      'w-new',
    );
  });

  it('deletes a saved workout only after confirming', async () => {
    const user = userEvent.setup();
    jest.mocked(fetchRecentWorkouts).mockResolvedValue([
      {
        id: 'w-old',
        createdAt: '2026-11-20T10:00:00Z',
        generator: 'rules',
        plan: { title: 'Rodagem leve', totalMinutes: 30, blocks: [] } as never,
        painRegions: [],
        feedback: null,
      },
    ]);
    jest.mocked(deleteWorkout).mockResolvedValue(undefined);
    useActiveWorkoutStore.getState().start({ id: 'w-old', title: 'Rodagem leve', forPain: false });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderWithQuery(
      <WorkoutBuilder userId="u1" defaultLevel="beginner" pains={[]} recentPaceSPerKm={null} />,
    );

    // No trash icon on the rows: a long press asks to delete.
    await user.press(screen.getByTestId('training-tab-mine'));
    expect(screen.queryByRole('button', { name: /^Apagar treino/ })).not.toBeOnTheScreen();
    await user.longPress(await screen.findByTestId('recent-workout-w-old'));
    const [title, message, buttons] = alert.mock.calls[0] ?? [];
    expect(title).toBe('Apagar este treino?');
    expect(message).toBe('Essa ação não pode ser desfeita.');
    expect(deleteWorkout).not.toHaveBeenCalled();

    (buttons as AlertButton[]).find((b) => b.text === 'Apagar')?.onPress?.();
    await waitFor(() => expect(deleteWorkout).toHaveBeenCalledWith('w-old', expect.anything()));
    await waitFor(() => expect(useActiveWorkoutStore.getState().active).toBeNull());
    alert.mockRestore();
  });

  it("builds today's workout from the plan and remembers the plan session", async () => {
    const user = userEvent.setup();
    const plan = generateTrainingPlan({
      goal: 'improve_pace',
      level: 'intermediate',
      weeks: 6,
      sessionsPerWeek: 3,
    });
    // Starting yesterday makes today day 1: the first session (intervals).
    const start = new Date();
    start.setDate(start.getDate() - 1);
    jest.mocked(fetchPlans).mockResolvedValue([
      {
        id: 'p1',
        name: null,
        goal: 'improve_pace',
        startDate: localIsoDate(start),
        plan,
        original: plan,
        completed: [],
        isActive: true,
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);
    await renderWithQuery(
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        goal="improve_pace"
        pains={[]}
        recentPaceSPerKm={330}
      />,
    );

    expect(await screen.findByText('Hoje')).toBeOnTheScreen();
    await user.press(screen.getByTestId('plan-session'));
    expect(await screen.findByTestId('workout-plan')).toBeOnTheScreen();
    expect(saveWorkout).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ type: 'intervals', durationMin: 45 }),
      expect.anything(),
      'w-new',
    );
    await user.press(screen.getByRole('button', { name: 'Iniciar este treino' }));
    expect(useActiveWorkoutStore.getState().active).toMatchObject({ planSessionKey: '1-1' });
  });

  it('gives a long run enough time', async () => {
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder userId="u1" defaultLevel="intermediate" pains={[]} recentPaceSPerKm={360} />,
    );
    await user.press(screen.getByTestId('training-tab-build'));
    await user.press(screen.getByRole('radio', { name: 'Longão' }));
    expect(screen.getByRole('radio', { name: '60 min' })).toBeChecked();
  });

  it('lowers the load for moderate pain', async () => {
    await renderWithQuery(
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        pains={[{ region: 'knee', side: 'left', intensity: 6 }]}
        recentPaceSPerKm={360}
      />,
    );

    await userEvent.setup().press(screen.getByTestId('training-tab-build'));
    await userEvent.setup().press(screen.getByRole('button', { name: 'Gerar treino' }));
    expect(await screen.findByTestId('workout-context')).toHaveTextContent(
      /poupando o joelho esquerdo/,
    );

    // One compact pill on the sheet; the full list opens on tap.
    const pill = await screen.findByRole('button', { name: /Adaptado · −40% de volume/ });
    expect(screen.queryByText(/Treino de tiros trocado por/)).not.toBeOnTheScreen();
    await userEvent.setup().press(pill);
    expect(screen.getByText('Adaptado para você')).toBeOnTheScreen();
    expect(screen.getByText(/Treino de tiros trocado por/)).toBeOnTheScreen();
    expect(screen.getByText(/Volume da parte principal reduzido em 40%/)).toBeOnTheScreen();
  });

  it('suspends running for severe leg pain', async () => {
    await renderWithQuery(
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        pains={[{ region: 'knee', side: 'left', intensity: 9 }]}
        recentPaceSPerKm={null}
      />,
    );
    await userEvent.setup().press(screen.getByTestId('training-tab-build'));
    await userEvent.setup().press(screen.getByRole('button', { name: 'Gerar treino' }));

    expect(await screen.findByText('Recuperação: sem corrida hoje')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Iniciar este treino' })).not.toBeOnTheScreen();
    // The single footnote opens the safety notes and the full health notice.
    await userEvent.setup().press(screen.getAllByLabelText('Aviso importante sobre sua saúde')[0]!);
    expect(screen.getByText(/especialmente agora que você relatou dor/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Base científica e fontes' })).toBeOnTheScreen();
  });
});

describe('WorkoutBuilder — new options', () => {
  it('generates from a free-text goal ("Outro")', async () => {
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder userId="u1" defaultLevel="intermediate" pains={[]} recentPaceSPerKm={360} />,
    );
    await user.press(screen.getByTestId('training-tab-build'));
    await user.press(screen.getByRole('radio', { name: 'Outro' }));
    expect(screen.getByRole('button', { name: 'Gerar treino' })).toBeDisabled();

    await user.type(screen.getByLabelText('O que você busca?'), 'Foco em subida');
    await user.press(screen.getByRole('button', { name: 'Gerar treino' }));

    await user.press(await screen.findByRole('button', { name: /Adaptado para você/ }));
    expect(screen.getByText(/foi lido como: treino de subidas/)).toBeOnTheScreen();
    expect(saveWorkout).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ type: 'custom', customGoal: 'Foco em subida' }),
      expect.objectContaining({ sessionType: 'hills' }),
      'w-new',
    );
  });

  it('offers the advanced level with heart-rate zones', async () => {
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder userId="u1" defaultLevel="intermediate" pains={[]} recentPaceSPerKm={330} />,
    );
    // The level comes from the profile; "Alterar" opens the three options.
    await user.press(screen.getByTestId('training-tab-build'));
    expect(screen.queryByRole('radio', { name: 'Avançado' })).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Nível: Intermediário. Alterar' }));
    await user.press(screen.getByRole('radio', { name: 'Avançado' }));
    await user.press(screen.getByRole('radio', { name: '60 min' }));
    await user.press(screen.getByRole('button', { name: 'Gerar treino' }));
    expect((await screen.findAllByText('Tiros de 1 km (VO2máx)')).length).toBeGreaterThan(0);
    await user.press(screen.getByRole('button', { name: 'Detalhes: Tiros de 1 km (VO2máx)' }));
    expect(screen.getByText(/· Z5$/)).toBeOnTheScreen();
  });

  it('recognizes a returning pain and repeats the previous adapted workout', async () => {
    const previous: SavedWorkout = {
      id: 'w-old',
      createdAt: new Date().toISOString(),
      generator: 'rules',
      plan: {
        title: 'Rodagem',
        summary: '30 min',
        totalMinutes: 30,
        blocks: [],
        adaptations: [],
        safetyNotes: [],
        sessionType: 'easy',
      },
      painRegions: ['knee'],
      feedback: 'helped',
    };
    jest.mocked(fetchRecentWorkouts).mockResolvedValue([previous]);
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        pains={[{ region: 'knee', side: 'left', intensity: 3 }]}
        recentPaceSPerKm={360}
        recurring={[{ region: 'knee', side: 'left', count: 3, lastAt: '', maxIntensity: 3 }]}
        status={(returning) => (
          <PainStatusRow
            consented
            pains={[{ region: 'knee', side: 'left' }]}
            returning={returning}
            onRepeat={returning?.onRepeat}
            onCheckup={jest.fn()}
            onGrant={jest.fn()}
          />
        )}
      />,
    );

    // One line replaces the big "dor recorrente" card.
    await waitFor(() =>
      expect(screen.getByTestId('pain-status')).toHaveTextContent(
        /Joelho esquerdo voltou 3× em 30 dias\s*·\s*Repetir treino adaptado/,
      ),
    );
    await user.press(screen.getByTestId('pain-status'));
    expect(screen.getByTestId('workout-plan')).toBeOnTheScreen();
    expect(saveWorkout).not.toHaveBeenCalled();
  });

  it('goes easier where the last check-in reported discomfort', async () => {
    jest.mocked(fetchRecentWorkouts).mockResolvedValue([
      {
        id: 'w-old',
        createdAt: new Date().toISOString(),
        generator: 'rules',
        plan: {
          title: 'x',
          summary: '',
          totalMinutes: 30,
          blocks: [],
          adaptations: [],
          safetyNotes: [],
        },
        painRegions: ['knee'],
        feedback: 'discomfort',
      },
    ]);
    const user = userEvent.setup();
    await renderWithQuery(
      <WorkoutBuilder
        userId="u1"
        defaultLevel="intermediate"
        pains={[{ region: 'knee', side: 'left', intensity: 3 }]}
        recentPaceSPerKm={360}
      />,
    );
    await user.press(screen.getByTestId('training-tab-build'));
    await waitFor(() => expect(fetchRecentWorkouts).toHaveBeenCalled());
    await user.press(screen.getByRole('button', { name: 'Gerar treino' }));
    expect(await screen.findByTestId('workout-context')).toHaveTextContent(
      /desconforto no último treino/,
    );
    await user.press(await screen.findByRole('button', { name: /Adaptado/ }));
    expect(screen.getByText(/desconforto após o último treino/)).toBeOnTheScreen();
  });
});

describe('WorkoutCheckIn', () => {
  it('saves how the workout felt', async () => {
    jest.mocked(saveWorkoutFeedback).mockResolvedValue(undefined);
    const onAnswered = jest.fn();
    await renderWithQuery(
      <WorkoutCheckIn userId="u1" workoutId="w1" runId="r1" onAnswered={onAnswered} />,
    );
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Ainda sinto desconforto' }));
    await waitFor(() => expect(saveWorkoutFeedback).toHaveBeenCalledWith('w1', 'discomfort', 'r1'));
    expect(
      await screen.findByText(/próximo treino para essa região terá uma carga menor/),
    ).toBeOnTheScreen();
    expect(onAnswered).toHaveBeenCalledWith('discomfort');
  });
});

describe('PainMapSection', () => {
  it('records pain when a body region is tapped', async () => {
    const user = userEvent.setup();
    jest.mocked(fetchOpenPains).mockResolvedValue([]);
    jest.mocked(setPain).mockResolvedValue(undefined);
    await renderWithQuery(<PainMapSection userId="u1" sex="female" />);

    await user.press(await screen.findByRole('button', { name: 'Escolher pela lista' }));
    await user.press(screen.getByRole('button', { name: 'Joelho esquerdo' }));
    expect(
      await screen.findByText('Como está a dor ou desconforto nesta região?'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('radio', { name: /Moderada/ }));

    await waitFor(() => expect(setPain).toHaveBeenCalledWith('u1', undefined, 'knee', 'left', 6));
  });

  it('opens the pain sheet when a zone of the 3D body is tapped', async () => {
    const user = userEvent.setup();
    jest.mocked(fetchOpenPains).mockResolvedValue([]);
    await renderWithQuery(<PainMapSection userId="u1" sex="male" />);

    await user.press(await screen.findByTestId('body-3d'));
    expect(
      await screen.findByText('Como está a dor ou desconforto nesta região?'),
    ).toBeOnTheScreen();
  });

  it('reaches the upper body and the IT band through the list', async () => {
    const user = userEvent.setup();
    jest.mocked(fetchOpenPains).mockResolvedValue([]);
    await renderWithQuery(<PainMapSection userId="u1" sex="male" />);

    await user.press(await screen.findByRole('button', { name: 'Escolher pela lista' }));
    expect(screen.getByRole('button', { name: 'Ombro direito' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Banda iliotibial esquerda' })).toBeOnTheScreen();
  });

  it('lists open pains and offers to clear them', async () => {
    const user = userEvent.setup();
    jest
      .mocked(fetchOpenPains)
      .mockResolvedValue([
        { id: 'p1', region: 'lower_back', side: 'center', intensity: 3, createdAt: '' },
      ]);
    await renderWithQuery(<PainMapSection userId="u1" sex={null} />);

    await user.press(await screen.findByRole('button', { name: 'Editar dor: Lombar' }));
    expect(screen.getByRole('button', { name: 'Não sinto mais dor aqui' })).toBeOnTheScreen();
  });

  it('removes a pain straight from its chip', async () => {
    const user = userEvent.setup();
    jest
      .mocked(fetchOpenPains)
      .mockResolvedValue([
        { id: 'p1', region: 'lower_back', side: 'center', intensity: 6, createdAt: '' },
      ]);
    jest.mocked(resolvePain).mockResolvedValue(undefined);
    await renderWithQuery(<PainMapSection userId="u1" sex={null} />);

    await user.press(await screen.findByRole('button', { name: 'Remover dor: Lombar' }));
    await waitFor(() => expect(resolvePain).toHaveBeenCalledWith('p1'));
  });
});

describe('pain history', () => {
  const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  const knee = (id: string, days: number, resolved = true) => ({
    id,
    region: 'knee' as const,
    side: 'right' as const,
    intensity: 6,
    createdAt: daysAgo(days),
    resolvedAt: resolved ? daysAgo(days - 1) : null,
  });

  it('warns when a past pain comes back', async () => {
    const user = userEvent.setup();
    jest.mocked(fetchOpenPains).mockResolvedValue([]);
    jest.mocked(fetchPainHistory).mockResolvedValue([knee('1', 5), knee('2', 15)]);
    await renderWithQuery(<PainMapSection userId="u1" sex="male" />);

    await user.press(await screen.findByRole('button', { name: 'Escolher pela lista' }));
    await user.press(screen.getByRole('button', { name: 'Joelho direito' }));
    expect(
      await screen.findByText(/Essa dor no joelho direito voltou — você já a relatou 2 vezes/),
    ).toBeOnTheScreen();
  });

  it('shows recurring pains and every episode', async () => {
    jest
      .mocked(fetchPainHistory)
      .mockResolvedValue([knee('1', 2, false), knee('2', 9), knee('3', 20)]);
    await renderWithQuery(<PainHistoryView userId="u1" />);

    expect(await screen.findByText('Dores recorrentes')).toBeOnTheScreen();
    expect(screen.getByText(/3 vezes nos últimos 30 dias/)).toBeOnTheScreen();
    expect(screen.getAllByText('Resolvida')).toHaveLength(2);
    expect(screen.getByText('Em aberto')).toBeOnTheScreen();
  });
});
