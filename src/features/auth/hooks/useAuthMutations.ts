import { useMutation } from '@tanstack/react-query';

import {
  requestPasswordReset,
  resendSignupCode,
  signIn,
  signOut,
  signUp,
  type SignUpInput,
  updatePassword,
  verifyRecoveryCode,
  verifySignupCode,
} from '../api/auth.api';

type EmailCode = { email: string; code: string };

export function useSignIn() {
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      signIn(email, password),
  });
}

export function useSignUp() {
  return useMutation({ mutationFn: (input: SignUpInput) => signUp(input) });
}

export function useVerifySignupCode() {
  return useMutation({ mutationFn: ({ email, code }: EmailCode) => verifySignupCode(email, code) });
}

export function useResendSignupCode() {
  return useMutation({ mutationFn: (email: string) => resendSignupCode(email) });
}

export function useRequestPasswordReset() {
  return useMutation({ mutationFn: (email: string) => requestPasswordReset(email) });
}

export function useVerifyRecoveryCode() {
  return useMutation({
    mutationFn: ({ email, code }: EmailCode) => verifyRecoveryCode(email, code),
  });
}

export function useUpdatePassword() {
  return useMutation({ mutationFn: (password: string) => updatePassword(password) });
}

export function useSignOut() {
  return useMutation({ mutationFn: signOut });
}
