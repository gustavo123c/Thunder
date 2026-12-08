import { create } from 'zustand';

/**
 * In-memory auth flags shared by the API layer and the AuthProvider.
 *
 * - `recoveryHold`: verifying a password recovery code signs the user in, but the app must stay
 *   on the recovery screen until a new password is saved. While it is on, the AuthProvider
 *   reports no session, so the navigation gate keeps the sign-in screens mounted.
 * - `userSignOut`: set right before a sign out the user asked for, so a SIGNED_OUT that comes
 *   from an expired or revoked session can be told apart (and explained on the sign-in screen).
 * - `signedOutReason`: why the last session ended, shown once on the sign-in screen.
 */
type AuthSessionState = {
  recoveryHold: boolean;
  userSignOut: boolean;
  signedOutReason: 'expired' | null;
  setRecoveryHold: (hold: boolean) => void;
  markUserSignOut: () => void;
  sessionEnded: () => void;
  clearSignedOutReason: () => void;
};

export const useAuthSessionStore = create<AuthSessionState>()((set, get) => ({
  recoveryHold: false,
  userSignOut: false,
  signedOutReason: null,
  setRecoveryHold: (recoveryHold) => set({ recoveryHold }),
  markUserSignOut: () => set({ userSignOut: true }),
  sessionEnded: () =>
    set({ userSignOut: false, signedOutReason: get().userSignOut ? null : 'expired' }),
  clearSignedOutReason: () => set({ signedOutReason: null }),
}));
