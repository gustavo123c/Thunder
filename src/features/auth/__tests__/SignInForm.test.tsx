import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent } from '@testing-library/react-native';

import { resendSignupCode, signIn } from '../api/auth.api';
import { SignInForm } from '../components/SignInForm';
import { useAuthSessionStore } from '../store/auth-session.store';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

jest.mock('../api/auth.api', () => ({
  signIn: jest.fn(),
  resendSignupCode: jest.fn(),
}));

const mockedSignIn = jest.mocked(signIn);
const mockedResend = jest.mocked(resendSignupCode);
let queryClient: QueryClient;

async function renderForm() {
  queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <SignInForm />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useAuthSessionStore.setState({ signedOutReason: null, userSignOut: false, recoveryHold: false });
});
afterEach(() => queryClient.clear());

it('validates fields before calling the API', async () => {
  const user = userEvent.setup();
  await renderForm();

  await user.press(screen.getByTestId('sign-in-submit'));

  expect(screen.getByText('Informe um e-mail válido.')).toBeOnTheScreen();
  expect(screen.getByText('Informe sua senha.')).toBeOnTheScreen();
  expect(mockedSignIn).not.toHaveBeenCalled();
});

it('clears a field error as soon as that field is edited', async () => {
  const user = userEvent.setup();
  await renderForm();

  await user.press(screen.getByTestId('sign-in-submit'));
  await user.type(screen.getByTestId('sign-in-email'), 'a');

  expect(screen.queryByText('Informe um e-mail válido.')).toBeNull();
  expect(screen.getByText('Informe sua senha.')).toBeOnTheScreen();
});

it('shows a Portuguese message for wrong credentials and hides it on the next edit', async () => {
  const user = userEvent.setup();
  mockedSignIn.mockRejectedValue({ code: 'invalid_credentials', status: 400 });
  await renderForm();

  await user.type(screen.getByTestId('sign-in-email'), 'ana@thunder.app');
  await user.type(screen.getByTestId('sign-in-password'), 'errada123');
  await user.press(screen.getByTestId('sign-in-submit'));

  expect(mockedSignIn).toHaveBeenCalledWith('ana@thunder.app', 'errada123');
  expect(await screen.findByText('E-mail ou senha incorretos.')).toBeOnTheScreen();

  await user.type(screen.getByTestId('sign-in-password'), '4');
  expect(screen.queryByText('E-mail ou senha incorretos.')).toBeNull();
});

it('shows and hides the password with the eye button', async () => {
  const user = userEvent.setup();
  await renderForm();

  const password = screen.getByTestId('sign-in-password');
  expect(password).toHaveProp('secureTextEntry', true);

  await user.press(screen.getByLabelText('Mostrar senha'));
  expect(screen.getByTestId('sign-in-password')).toHaveProp('secureTextEntry', false);

  await user.press(screen.getByLabelText('Ocultar senha'));
  expect(screen.getByTestId('sign-in-password')).toHaveProp('secureTextEntry', true);
});

it('opens password recovery with the typed e-mail', async () => {
  const user = userEvent.setup();
  await renderForm();

  await user.type(screen.getByTestId('sign-in-email'), ' ana@thunder.app ');
  await user.press(screen.getByTestId('sign-in-forgot'));

  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/forgot-password',
    params: { email: 'ana@thunder.app' },
  });
});

it('offers a new confirmation code when the e-mail is not confirmed', async () => {
  const user = userEvent.setup();
  mockedSignIn.mockRejectedValue({ code: 'email_not_confirmed', status: 400 });
  mockedResend.mockResolvedValue();
  await renderForm();

  await user.type(screen.getByTestId('sign-in-email'), 'Ana@Thunder.app');
  await user.type(screen.getByTestId('sign-in-password'), 'corrida123');
  await user.press(screen.getByTestId('sign-in-submit'));

  expect(await screen.findByText(/ainda não foi confirmado/)).toBeOnTheScreen();
  await user.press(screen.getByTestId('sign-in-resend-confirmation'));

  expect(mockedResend).toHaveBeenCalledWith('ana@thunder.app');
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/verify-email',
    params: { email: 'ana@thunder.app' },
  });
});

it('explains a session that ended on its own, until the next edit', async () => {
  const user = userEvent.setup();
  await act(() => useAuthSessionStore.setState({ signedOutReason: 'expired' }));
  await renderForm();

  expect(screen.getByText(/Sua sessão terminou/)).toBeOnTheScreen();
  await user.type(screen.getByTestId('sign-in-email'), 'a');
  expect(screen.queryByText(/Sua sessão terminou/)).toBeNull();
});

it('switches to sign up', async () => {
  const user = userEvent.setup();
  await renderForm();
  await user.press(screen.getByTestId('sign-in-to-sign-up'));
  expect(mockRouter.replace).toHaveBeenCalledWith('/sign-up');
});
