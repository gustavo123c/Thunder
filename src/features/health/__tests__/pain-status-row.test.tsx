import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fetchAnamnese } from '../api/anamnese.api';
import { AnamnesePrompt } from '../components/AnamnesePrompt';
import { PainStatusRow, sparingText } from '../components/PainStatusRow';
import { useAnamnesePromptStore } from '../store/anamnese-prompt.store';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../api/anamnese.api', () => ({
  fetchAnamnese: jest.fn(),
  upsertAnamnese: jest.fn(),
  deleteAnamnese: jest.fn(),
}));

const handlers = () => ({ onCheckup: jest.fn(), onGrant: jest.fn(), onRepeat: jest.fn() });

describe('PainStatusRow', () => {
  it('without pains invites to the check-up', async () => {
    const h = handlers();
    await render(<PainStatusRow consented pains={[]} {...h} />);
    expect(screen.getByTestId('pain-status')).toHaveTextContent(/Sem dores\s*·\s*Fazer check-up/);
    await userEvent.setup().press(screen.getByTestId('pain-status'));
    expect(h.onCheckup).toHaveBeenCalled();
  });

  it('with pains says which regions are spared and offers a review', async () => {
    const h = handlers();
    await render(
      <PainStatusRow
        consented
        pains={[
          { region: 'knee', side: 'right' },
          { region: 'calf', side: 'left' },
        ]}
        {...h}
      />,
    );
    expect(screen.getByTestId('pain-status')).toHaveTextContent(
      /Poupando o joelho direito e a panturrilha esquerda\s*·\s*Revisar/,
    );
    await userEvent.setup().press(screen.getByTestId('pain-status'));
    expect(h.onCheckup).toHaveBeenCalled();
  });

  it('counts regions when there are more than two', () => {
    expect(
      sparingText([
        { region: 'knee', side: 'right' },
        { region: 'calf', side: 'left' },
        { region: 'hip', side: 'right' },
      ]),
    ).toBe('Poupando 3 regiões');
  });

  it('offers to repeat the adapted workout for a returning pain', async () => {
    const h = handlers();
    await render(
      <PainStatusRow
        consented
        pains={[{ region: 'knee', side: 'right' }]}
        returning={{ region: 'knee', side: 'right', count: 3 }}
        {...h}
      />,
    );
    expect(screen.getByTestId('pain-status')).toHaveTextContent(
      /Joelho direito voltou 3× em 30 dias\s*·\s*Repetir treino adaptado/,
    );
    await userEvent.setup().press(screen.getByTestId('pain-status'));
    expect(h.onRepeat).toHaveBeenCalled();
    expect(h.onCheckup).not.toHaveBeenCalled();
  });

  it('without consent asks to turn adapted workouts on', async () => {
    const h = handlers();
    await render(<PainStatusRow consented={false} pains={[]} {...h} />);
    expect(screen.getByTestId('pain-status')).toHaveTextContent(
      /Treinos adaptados a dores desligados\s*·\s*Ativar/,
    );
    await userEvent.setup().press(screen.getByTestId('pain-status'));
    expect(h.onGrant).toHaveBeenCalled();
  });
});

describe('AnamnesePrompt', () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  afterEach(() => {
    queryClient.clear();
    useAnamnesePromptStore.setState({ dismissed: false });
  });

  it('opens the questionnaire and stays dismissed once closed', async () => {
    jest.mocked(fetchAnamnese).mockResolvedValue(null);
    await render(
      <QueryClientProvider client={queryClient}>
        <AnamnesePrompt userId="u1" />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.press(await screen.findByTestId('anamnese-prompt'));
    expect(router.push).toHaveBeenCalledWith('/anamnese');

    await user.press(screen.getByRole('button', { name: 'Agora não' }));
    expect(screen.queryByTestId('anamnese-prompt')).not.toBeOnTheScreen();
    // Kept in the persisted store (on the device), not in screen state.
    expect(useAnamnesePromptStore.getState().dismissed).toBe(true);
  });
});
