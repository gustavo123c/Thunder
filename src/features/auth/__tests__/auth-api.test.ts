import { supabase } from '@/services/supabase/client';

import {
  cancelRecovery,
  requestPasswordReset,
  resendSignupCode,
  signIn,
  signOut,
  updatePassword,
  verifyRecoveryCode,
  verifySignupCode,
} from '../api/auth.api';
import { useAuthSessionStore } from '../store/auth-session.store';

jest.mock('@/services/supabase/client', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
      verifyOtp: jest.fn(),
      resend: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      updateUser: jest.fn(),
    },
  },
}));

const auth = jest.mocked(supabase.auth);
const ok = { data: {}, error: null } as never;
const fail = (code: string) => ({ data: {}, error: { code, status: 400 } }) as never;
const hold = () => useAuthSessionStore.getState().recoveryHold;

beforeEach(() => {
  jest.clearAllMocks();
  useAuthSessionStore.setState({ recoveryHold: false, userSignOut: false, signedOutReason: null });
});

it('normalizes the e-mail and the code', async () => {
  auth.signInWithPassword.mockResolvedValue(ok);
  auth.verifyOtp.mockResolvedValue(ok);
  auth.resend.mockResolvedValue(ok);
  auth.resetPasswordForEmail.mockResolvedValue(ok);

  await signIn(' Ana@Thunder.App ', 'x');
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'ana@thunder.app', password: 'x' });

  await verifySignupCode('Ana@Thunder.App', '12 34 56');
  expect(auth.verifyOtp).toHaveBeenCalledWith({
    email: 'ana@thunder.app',
    token: '123456',
    type: 'signup',
  });

  await resendSignupCode('Ana@Thunder.App');
  expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ana@thunder.app' });

  await requestPasswordReset('Ana@Thunder.App');
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@thunder.app');
});

it('holds the recovery session until the new password is saved', async () => {
  auth.verifyOtp.mockResolvedValue(ok);
  auth.updateUser.mockResolvedValueOnce(fail('same_password')).mockResolvedValueOnce(ok);

  await verifyRecoveryCode('ana@thunder.app', '123456');
  expect(auth.verifyOtp).toHaveBeenCalledWith(expect.objectContaining({ type: 'recovery' }));
  expect(hold()).toBe(true);

  await expect(updatePassword('antiga123')).rejects.toEqual({
    code: 'same_password',
    status: 400,
  });
  expect(hold()).toBe(true);

  await updatePassword('novasenha1');
  expect(auth.updateUser).toHaveBeenLastCalledWith({ password: 'novasenha1' });
  expect(hold()).toBe(false);
});

it('releases the hold when the code is wrong', async () => {
  auth.verifyOtp.mockResolvedValue(fail('otp_expired'));
  await expect(verifyRecoveryCode('ana@thunder.app', '000000')).rejects.toMatchObject({
    code: 'otp_expired',
  });
  expect(hold()).toBe(false);
});

it('cancelling a held recovery signs out on this device only', async () => {
  auth.signOut.mockResolvedValue({ error: null });
  await cancelRecovery();
  expect(auth.signOut).not.toHaveBeenCalled();

  useAuthSessionStore.setState({ recoveryHold: true });
  await cancelRecovery();
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(hold()).toBe(false);
});

it('signs out on the device even when the server cannot be reached', async () => {
  auth.signOut
    .mockResolvedValueOnce({ error: { name: 'AuthRetryableFetchError', status: 0 } } as never)
    .mockResolvedValueOnce({ error: null });

  await signOut();

  expect(auth.signOut).toHaveBeenNthCalledWith(1);
  expect(auth.signOut).toHaveBeenNthCalledWith(2, { scope: 'local' });
  expect(useAuthSessionStore.getState().userSignOut).toBe(true);
});
