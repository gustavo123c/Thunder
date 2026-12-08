import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Runs already written to the health app, newest last (enough to cover any retry). */
const SAVED_LIMIT = 200;

type HealthSyncState = {
  /** Off until the runner turns it on (and grants the health app's permissions). */
  enabled: boolean;
  savedRunIds: string[];
  setEnabled: (enabled: boolean) => void;
  markSaved: (clientId: string) => void;
};

/** Kept on this device: the permission and the health app live on it. */
export const useHealthSyncStore = create<HealthSyncState>()(
  persist(
    (set) => ({
      enabled: false,
      savedRunIds: [],
      setEnabled: (enabled) => set({ enabled }),
      markSaved: (clientId) =>
        set((state) =>
          state.savedRunIds.includes(clientId)
            ? state
            : { savedRunIds: [...state.savedRunIds, clientId].slice(-SAVED_LIMIT) },
        ),
    }),
    { name: 'thunder.health-sync', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
