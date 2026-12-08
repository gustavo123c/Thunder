import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type LockScreenSettings = {
  /** Step, remaining and pace on the lock screen while recording. On by default. */
  enabled: boolean;
  /** Android: the notification permission was asked once at the start of a run. */
  askedPermission: boolean;
  setEnabled: (enabled: boolean) => void;
  markAsked: () => void;
};

export const useLockScreenSettings = create<LockScreenSettings>()(
  persist(
    (set) => ({
      enabled: true,
      askedPermission: false,
      setEnabled: (enabled) => set({ enabled }),
      markAsked: () => set({ askedPermission: true }),
    }),
    { name: 'thunder.lock-screen', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
