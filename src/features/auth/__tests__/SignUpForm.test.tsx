import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@testing-library/react-native';

import { signUp } from '../api/auth.api';
import { SignUpForm } from '../components/SignUpForm';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

jest.mock('../api/auth.api', () => ({ signUp: jest.fn() }));

const mockedSignUp = jest.mocked(signUp);
let queryClient: QueryClient;

async function renderForm() {
  queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <SignUpForm />
    </QueryClientProvider>,
  );
}

async function fill(user: ReturnType<typeof userEvent.setup>, password = 'corrida123') {
  await user.type(screen.getByTestId('sign-up-name'), 'Ana');
  await user.type(screen.getByTestId('sign-up-email'), ' Ana@Thunder.app ');
  await user.type(screen.getByTestId('sign-up-password'), password);
  await user.type(screen.getByTestId('sign-up-password-confirm'), 'corrida123');
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => queryClient.clear());

it('checks password length and confirmation before calling the API', async () => {
  const user = userEvent.setup();
  await renderForm();

  await fill(user, 'curta');
  await user.press(screen.getByTestId('sign-up-submit'));

  expect(screen.getByText(/pelo menos 8 caracteres/)).toBeOnTheScreen();
  expect(screen.getByText('As senhas não coincidem.')).toBeOnTheScreen();
  expect(mockedSignUp).not.toHaveBeenCalled();

  await user.type(screen.getByTestId('sign-up-password-confirm'), 'x');
  expect(screen.queryByText('As senhas não coincidem.')).toBeNull();
  expect(screen.getByText(/pelo menos 8 caracteres/)).toBeOnTheScreen();
});

it('opens the code screen when the account needs e-mail confirmation', async () => {
  const user = userEvent.setup();
  mockedSignUp.mockResolvedValue({ hasSession: false });
  await renderForm();

  await fill(user);
  await user.press(screen.getByTestId('sign-up-submit'));

  expect(mockedSignUp).toHaveBeenCalledWith({
    email: 'ana@thunder.app',
    password: 'corrida123',
    fullName: 'Ana',
  });
  expect(mockRouter.replace).toHaveBeenCalledWith({
    pathname: '/verify-email',
    params: { email: 'ana@thunder.app' },
  });
});

it('stays put when the account opens a session (the gate moves on to the terms)', async () => {
  const user = userEvent.setup();
  mockedSignUp.mockResolvedValue({ hasSession: true });
  await renderForm();

  await fill(user);
  await user.press(screen.getByTestId('sign-up-submit'));

  expect(mockedSignUp).toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('points an existing e-mail to password recovery', async () => {
  const user = userEvent.setup();
  mockedSignUp.mockRejectedValue({ code: 'user_already_exists', status: 422 });
  await renderForm();

  await fill(user);
  await user.press(screen.getByTestId('sign-up-submit'));

  expect(await screen.findByText(/Já existe uma conta/)).toBeOnTheScreen();
  await user.press(screen.getByTestId('sign-up-forgot'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/forgot-password',
    params: { email: 'Ana@Thunder.app' },
  });
});

it('shows the network message offline', async () => {
  const user = userEvent.setup();
  mockedSignUp.mockRejectedValue({ name: 'AuthRetryableFetchError', status: 0 });
  await renderForm();

  await fill(user);
  await user.press(screen.getByTestId('sign-up-submit'));

  expect(await screen.findByText(/Sem conexão/)).toBeOnTheScreen();
});
