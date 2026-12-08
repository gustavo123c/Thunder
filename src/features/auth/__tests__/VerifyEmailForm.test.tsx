import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent } from '@testing-library/react-native';

import { resendSignupCode, verifySignupCode } from '../api/auth.api';
import { VerifyEmailForm } from '../components/VerifyEmailForm';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

jest.mock('../api/auth.api', () => ({
  verifySignupCode: jest.fn(),
  resendSignupCode: jest.fn(),
}));

const mockedVerify = jest.mocked(verifySignupCode);
const mockedResend = jest.mocked(resendSignupCode);
let queryClient: QueryClient;

async function renderForm() {
  queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <VerifyEmailForm email="ana@thunder.app" />
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

it('confirms the account with the code from the e-mail', async () => {
  const user = userEvent.setup();
  mockedVerify.mockResolvedValue();
  await renderForm();

  expect(screen.getByText(/enviamos para ana@thunder.app/)).toBeOnTheScreen();
  await user.type(screen.getByTestId('verify-code'), '654321');
  await user.press(screen.getByTestId('verify-submit'));

  expect(mockedVerify).toHaveBeenCalledWith('ana@thunder.app', '654321');
});

it('explains a wrong code', async () => {
  const user = userEvent.setup();
  mockedVerify.mockRejectedValue({ code: 'otp_expired', status: 403 });
  await renderForm();

  await user.type(screen.getByTestId('verify-code'), '000000');
  await user.press(screen.getByTestId('verify-submit'));
  expect(await screen.findByText(/Código incorreto ou vencido/)).toBeOnTheScreen();
});

it('resends the confirmation e-mail after the 60 s wait', async () => {
  jest.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  mockedResend.mockResolvedValue();
  await renderForm();

  // A code was just sent by the sign-up screen.
  expect(screen.getByText('Reenviar código em 60 s')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(60_000));

  await user.press(screen.getByTestId('verify-resend'));
  expect(mockedResend).toHaveBeenCalledWith('ana@thunder.app');
  expect(await screen.findByText('Enviamos um novo código.')).toBeOnTheScreen();
});
