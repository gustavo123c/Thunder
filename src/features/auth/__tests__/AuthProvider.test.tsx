import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { queryClient } from '@/lib/query-client';
import { supabase } from '@/services/supabase/client';

import { AuthProvider, RESTORE_TIMEOUT_MS, useAuth } from '../AuthProvider';
import { useAuthSessionStore } from '../store/auth-session.store';

type Listener = (event: string, session: unknown) => void;
let listener: Listener;

jest.mock('@/services/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      signOut: jest.fn(() => Promise.resolve({ error: null })),
      onAuthStateChange: jest.fn((callback: Listener) => {
        listener = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }),
    },
  },
}));
jest.mock('@/services/monitoring', () => ({ setMonitoringUser: jest.fn() }));

const getSession = jest.mocked(supabase.auth.getSession);
const signOut = jest.mocked(supabase.auth.signOut);

const session = (id: string) => ({ user: { id }, access_token: 't' });

let latest: ReturnType<typeof useAuth>;
function Probe() {
  const auth = useAuth();
  useEffect(() => {
    latest = auth;
  });
  const state = auth.isRestoring
    ? auth.restoreStalled
      ? 'stalled'
      : 'restoring'
    : (auth.session?.user.id ?? 'signed-out');
  return <Text testID="state">{state}</Text>;
}

async function renderProvider() {
  await render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
}

const state = () => screen.getByTestId('state').props.children as string;

beforeEach(() => {
  jest.clearAllMocks();
  useAuthSessionStore.setState({ recoveryHold: false, userSignOut: false, signedOutReason: null });
});
afterEach(() => jest.useRealTimers());

it('restores the saved session', async () => {
  getSession.mockResolvedValue({ data: { session: session('u1') }, error: null } as never);
  await renderProvider();
  expect(state()).toBe('u1');
});

it('signs out locally when the saved session cannot be refreshed', async () => {
  getSession.mockResolvedValue({
    data: { session: null },
    error: { name: 'AuthApiError', code: 'refresh_token_not_found', status: 400 },
  } as never);
  await renderProvider();

  expect(state()).toBe('signed-out');
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
});

it('signs out locally when reading the session throws', async () => {
  getSession.mockRejectedValue(new Error('storage broken'));
  await renderProvider();

  expect(state()).toBe('signed-out');
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
});

it('keeps the saved session and offers a retry when offline', async () => {
  getSession.mockResolvedValueOnce({
    data: { session: null },
    error: { name: 'AuthRetryableFetchError', status: 0 },
  } as never);
  await renderProvider();

  expect(state()).toBe('stalled');
  expect(signOut).not.toHaveBeenCalled();

  getSession.mockResolvedValueOnce({ data: { session: session('u1') }, error: null } as never);
  await act(async () => latest.retryRestore());
  expect(state()).toBe('u1');
});

it('shows the retry screen when restoring takes too long, and can sign out from it', async () => {
  jest.useFakeTimers();
  getSession.mockReturnValue(new Promise(() => undefined) as never);
  await renderProvider();
  expect(state()).toBe('restoring');

  await act(() => jest.advanceTimersByTime(RESTORE_TIMEOUT_MS));
  expect(state()).toBe('stalled');

  await act(async () => latest.signOutLocally());
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(state()).toBe('signed-out');
});

it('ignores the initial event and follows later sign in / sign out', async () => {
  getSession.mockResolvedValue({ data: { session: null }, error: null } as never);
  await renderProvider();

  await act(async () => listener('INITIAL_SESSION', session('ghost')));
  expect(state()).toBe('signed-out');

  await act(async () => listener('SIGNED_IN', session('u1')));
  expect(state()).toBe('u1');
});

it('clears the cache when the account signs out or changes', async () => {
  const clear = jest.spyOn(queryClient, 'clear');
  getSession.mockResolvedValue({ data: { session: session('u1') }, error: null } as never);
  await renderProvider();
  expect(clear).not.toHaveBeenCalled();

  await act(async () => listener('SIGNED_IN', session('u2')));
  expect(clear).toHaveBeenCalledTimes(1);

  await act(async () => listener('SIGNED_OUT', null));
  expect(clear).toHaveBeenCalledTimes(2);
  clear.mockRestore();
});

it('tells an expired session from a sign out the user asked for', async () => {
  getSession.mockResolvedValue({ data: { session: session('u1') }, error: null } as never);
  await renderProvider();

  await act(async () => listener('SIGNED_OUT', null));
  expect(useAuthSessionStore.getState().signedOutReason).toBe('expired');

  useAuthSessionStore.setState({ signedOutReason: null });
  await act(async () => listener('SIGNED_IN', session('u1')));
  useAuthSessionStore.getState().markUserSignOut();
  await act(async () => listener('SIGNED_OUT', null));
  expect(useAuthSessionStore.getState().signedOutReason).toBeNull();
});

it('hides the session while a recovery code waits for the new password', async () => {
  getSession.mockResolvedValue({ data: { session: null }, error: null } as never);
  await renderProvider();

  await act(async () => {
    useAuthSessionStore.getState().setRecoveryHold(true);
    listener('SIGNED_IN', session('u1'));
  });
  expect(state()).toBe('signed-out');

  await act(async () => useAuthSessionStore.getState().setRecoveryHold(false));
  expect(state()).toBe('u1');
});
