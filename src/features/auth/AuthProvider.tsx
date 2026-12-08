import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { queryClient } from '@/lib/query-client';
import { setMonitoringUser } from '@/services/monitoring';
import { supabase } from '@/services/supabase/client';

import { useAuthSessionStore } from './store/auth-session.store';

type AuthState = {
  session: Session | null;
  /** True until the persisted session has been read from storage. */
  isRestoring: boolean;
  /**
   * Restoring is taking too long or could not reach the server (the saved session needs a
   * refresh and there is no connection). The app shows a retry screen instead of the splash.
   */
  restoreStalled: boolean;
  /** Reads the saved session again (the "Tentar de novo" button). */
  retryRestore: () => void;
  /** Forgets the saved session on this device and opens the sign-in screen. */
  signOutLocally: () => void;
};

/** After this long without a session answer, show the retry screen instead of the splash. */
export const RESTORE_TIMEOUT_MS = 8000;

const AuthContext = createContext<AuthState | null>(null);

type RestoreResult = { session: Session | null; offline: boolean };

function isNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { name, status } = error as { name?: string; status?: number };
  return name === 'AuthRetryableFetchError' || status === 0;
}

async function forgetLocalSession(): Promise<void> {
  useAuthSessionStore.getState().markUserSignOut();
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
}

/**
 * Reads the saved session. supabase-js refreshes an expired access token here: if the refresh
 * token was rejected (revoked, already used, account deleted) the session is dropped on this
 * device; if only the network failed, the saved session is kept and the caller can retry.
 */
async function restoreSession(): Promise<RestoreResult> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (!error) return { session: data.session, offline: false };
    if (isNetworkError(error)) return { session: null, offline: true };
  } catch (error) {
    if (isNetworkError(error)) return { session: null, offline: true };
  }
  await forgetLocalSession();
  return { session: null, offline: false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [restoreStalled, setRestoreStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const recoveryHold = useAuthSessionStore((state) => state.recoveryHold);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) setRestoreStalled(true);
    }, RESTORE_TIMEOUT_MS);

    void restoreSession().then(({ session: restored, offline }) => {
      if (!active) return;
      clearTimeout(timer);
      if (offline) {
        setRestoreStalled(true);
        return;
      }
      setSession(restored);
      setIsRestoring(false);
      setRestoreStalled(false);
    });

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [attempt]);

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // The first answer comes from restoreSession, which tells a network failure apart.
      if (event === 'INITIAL_SESSION') return;
      setSession(nextSession);
      setIsRestoring(false);
      setRestoreStalled(false);
      if (event === 'SIGNED_OUT') useAuthSessionStore.getState().sessionEnded();
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  // Never leak one user's cached data to the next: clear the cache when the account changes
  // (sign out, or a different account signed in without a sign out in between).
  const userId = session?.user.id ?? null;
  const previousUserId = useRef<string | null>(null);
  useEffect(() => {
    if (previousUserId.current !== null && previousUserId.current !== userId) queryClient.clear();
    previousUserId.current = userId;
    // Crash reports carry only the anonymous auth id, never the e-mail or name.
    setMonitoringUser(userId);
  }, [userId]);

  const retryRestore = useCallback(() => {
    setRestoreStalled(false);
    setAttempt((value) => value + 1);
  }, []);

  const signOutLocally = useCallback(() => {
    void forgetLocalSession().then(() => {
      setSession(null);
      setIsRestoring(false);
      setRestoreStalled(false);
    });
  }, []);

  // While a recovery code is being turned into a new password, the app stays on that screen.
  const exposedSession = recoveryHold ? null : session;

  const value = useMemo(
    () => ({
      session: exposedSession,
      isRestoring,
      restoreStalled,
      retryRestore,
      signOutLocally,
    }),
    [exposedSession, isRestoring, restoreStalled, retryRestore, signOutLocally],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

/** Signed-in user id. Only call from screens behind the auth guard. */
export function useUserId(): string {
  const { session } = useAuth();
  if (!session) throw new Error('useUserId called without a session');
  return session.user.id;
}
