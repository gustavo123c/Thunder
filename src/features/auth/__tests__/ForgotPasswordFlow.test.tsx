import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent } from '@testing-library/react-native';

import {
  cancelRecovery,
  requestPasswordReset,
  updatePassword,
  verifyRecoveryCode,
} from '../api/auth.api';
import { CODE_SENT_MESSAGE, ForgotPasswordFlow } from '../components/ForgotPasswordFlow';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

jest.mock('../api/auth.api', () => ({
  requestPasswordReset: jest.fn(),
  verifyRecoveryCode: jest.fn(),
  updatePassword: jest.fn(),
  cancelRecovery: jest.fn(() => Promise.resolve()),
}));

const mockedRequest = jest.mocked(requestPasswordReset);
const mockedVerify = jest.mocked(verifyRecoveryCode);
const mockedUpdate = jest.mocked(updatePassword);
const mockedCancel = jest.mocked(cancelRecovery);
let queryClient: QueryClient;

async function renderFlow(initialEmail = '') {
  queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ForgotPasswordFlow initialEmail={initialEmail} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedRequest.mockResolvedValue();
});
afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

it('goes from e-mail to code to new password', async () => {
  const user = userEvent.setup();
  mockedVerify.mockResolvedValue();
  mockedUpdate.mockResolvedValue();
  await renderFlow('Ana@Thunder.app');

  expect(screen.getByTestId('forgot-email')).toHaveProp('value', 'Ana@Thunder.app');
  await user.press(screen.getByTestId('forgot-submit'));
  expect(mockedRequest).toHaveBeenCalledWith('ana@thunder.app');

  // Same answer whether or not the account exists.
  expect(await screen.findByText(CODE_SENT_MESSAGE)).toBeOnTheScreen();
  await user.type(screen.getByTestId('forgot-code'), '123 456');
  await user.press(screen.getByTestId('forgot-code-submit'));
  expect(mockedVerify).toHaveBeenCalledWith('Ana@Thunder.app', '123456');

  await user.type(await screen.findByTestId('forgot-password'), 'novasenha1');
  await user.type(screen.getByTestId('forgot-password-confirm'), 'novasenha1');
  await user.press(screen.getByTestId('forgot-password-submit'));
  expect(mockedUpdate).toHaveBeenCalledWith('novasenha1');
});

it('asks for a valid e-mail first', async () => {
  const user = userEvent.setup();
  await renderFlow();

  await user.press(screen.getByTestId('forgot-submit'));
  expect(screen.getByText('Informe um e-mail válido.')).toBeOnTheScreen();
  expect(mockedRequest).not.toHaveBeenCalled();
});

it('needs all 6 digits and explains a wrong or expired code', async () => {
  const user = userEvent.setup();
  mockedVerify.mockRejectedValueOnce({ code: 'otp_expired', status: 403 });
  await renderFlow('ana@thunder.app');
  await user.press(screen.getByTestId('forgot-submit'));

  await user.type(await screen.findByTestId('forgot-code'), '123');
  await user.press(screen.getByTestId('forgot-code-submit'));
  expect(screen.getByText('Digite os 6 números do código.')).toBeOnTheScreen();
  expect(mockedVerify).not.toHaveBeenCalled();

  await user.type(screen.getByTestId('forgot-code'), '999');
  await user.press(screen.getByTestId('forgot-code-submit'));
  expect(await screen.findByText(/Código incorreto ou vencido/)).toBeOnTheScreen();
  expect(screen.queryByTestId('forgot-password')).toBeNull();

  // Editing the code clears the message.
  await user.clear(screen.getByTestId('forgot-code'));
  expect(screen.queryByText(/Código incorreto ou vencido/)).toBeNull();
});

it('lets the code be sent again only after 60 s', async () => {
  jest.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await renderFlow('ana@thunder.app');
  await user.press(screen.getByTestId('forgot-submit'));

  expect(await screen.findByText('Reenviar código em 60 s')).toBeOnTheScreen();
  await user.press(screen.getByTestId('forgot-resend'));
  expect(mockedRequest).toHaveBeenCalledTimes(1);

  await act(() => jest.advanceTimersByTime(30_000));
  expect(screen.getByText('Reenviar código em 30 s')).toBeOnTheScreen();

  await act(() => jest.advanceTimersByTime(30_000));
  await user.press(screen.getByText('Reenviar código'));
  expect(mockedRequest).toHaveBeenCalledTimes(2);
  expect(await screen.findByText('Enviamos um novo código.')).toBeOnTheScreen();
  expect(screen.getByText('Reenviar código em 60 s')).toBeOnTheScreen();
});

it('shows the rate limit message when Supabase refuses another e-mail', async () => {
  const user = userEvent.setup();
  mockedRequest.mockRejectedValue({ code: 'over_email_send_rate_limit', status: 429 });
  await renderFlow('ana@thunder.app');

  await user.press(screen.getByTestId('forgot-submit'));
  expect(await screen.findByText(/Muitos e-mails enviados/)).toBeOnTheScreen();
  expect(screen.queryByTestId('forgot-code')).toBeNull();
});

it('rejects a reused password with a clear message', async () => {
  const user = userEvent.setup();
  mockedVerify.mockResolvedValue();
  mockedUpdate.mockRejectedValue({ code: 'same_password', status: 422 });
  await renderFlow('ana@thunder.app');
  await user.press(screen.getByTestId('forgot-submit'));
  await user.type(await screen.findByTestId('forgot-code'), '123456');
  await user.press(screen.getByTestId('forgot-code-submit'));

  await user.type(await screen.findByTestId('forgot-password'), 'antiga123');
  await user.type(screen.getByTestId('forgot-password-confirm'), 'antiga123');
  await user.press(screen.getByTestId('forgot-password-submit'));
  expect(await screen.findByText(/diferente da anterior/)).toBeOnTheScreen();
});

it('drops the half-finished recovery session when leaving the screen', async () => {
  const user = userEvent.setup();
  mockedVerify.mockResolvedValue();
  mockRouter.canGoBack.mockReturnValue(true);
  const view = await renderFlow('ana@thunder.app');
  await user.press(screen.getByTestId('forgot-submit'));
  await user.type(await screen.findByTestId('forgot-code'), '123456');
  await user.press(screen.getByTestId('forgot-code-submit'));
  await screen.findByTestId('forgot-password');

  await user.press(screen.getByTestId('auth-back'));
  expect(mockedCancel).toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalled();

  mockedCancel.mockClear();
  await view.unmount();
  expect(mockedCancel).toHaveBeenCalled();
});
