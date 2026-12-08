import { supabase } from '@/services/supabase/client';

import { normalizeCode, normalizeEmail } from '../credentials';
import { useAuthSessionStore } from '../store/auth-session.store';

export type SignUpInput = {
  email: string;
  password: string;
  fullName?: string;
};

export type SignUpResult = {
  /** false when the project requires e-mail confirmation (a code) before the first sign in. */
  hasSession: boolean;
};

export async function signIn(email: string, password: string): Promise<void> {
  // A recovery left halfway must not keep this new session out of the app.
  useAuthSessionStore.getState().setRecoveryHold(false);
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error) throw error;
}

export async function signUp({ email, password, fullName }: SignUpInput): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(email),
    password,
    // Read by the handle_new_user trigger to prefill profiles.full_name.
    options: { data: fullName?.trim() ? { full_name: fullName.trim() } : {} },
  });
  if (error) throw error;
  return { hasSession: data.session !== null };
}

/** Confirms a new account with the 6-digit code from the "Confirm signup" e-mail. */
export async function verifySignupCode(email: string, code: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    email: normalizeEmail(email),
    token: normalizeCode(code),
    type: 'signup',
  });
  if (error) throw error;
}

/** Sends the sign-up confirmation e-mail (with a new code) again. */
export async function resendSignupCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email) });
  if (error) throw error;
}

/**
 * Sends the "Reset Password" e-mail with a 6-digit code. Supabase answers the same way whether
 * or not the account exists, and the screen says so too ("se existir uma conta…").
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email));
  if (error) throw error;
}

/**
 * Checks the recovery code. On success Supabase signs the user in; the session is held back
 * from the app (see auth-session.store) until `updatePassword` or `cancelRecovery`.
 */
export async function verifyRecoveryCode(email: string, code: string): Promise<void> {
  const { setRecoveryHold } = useAuthSessionStore.getState();
  setRecoveryHold(true);
  const { error } = await supabase.auth.verifyOtp({
    email: normalizeEmail(email),
    token: normalizeCode(code),
    type: 'recovery',
  });
  if (error) {
    setRecoveryHold(false);
    throw error;
  }
}

/** Saves the new password chosen during recovery and lets the session into the app. */
export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  useAuthSessionStore.getState().setRecoveryHold(false);
}

/** Leaves the recovery flow after the code was accepted: forgets that session on this device. */
export async function cancelRecovery(): Promise<void> {
  const store = useAuthSessionStore.getState();
  if (!store.recoveryHold) return;
  store.markUserSignOut();
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  store.setRecoveryHold(false);
}

export async function signOut(): Promise<void> {
  useAuthSessionStore.getState().markUserSignOut();
  const { error } = await supabase.auth.signOut();
  if (!error) return;
  // The server could not revoke the token (offline, expired): still sign out on this device.
  await supabase.auth.signOut({ scope: 'local' });
}
