import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Workout } from '@/domain/training/workout-model';

/**
 * The workout being edited, saved on every change: if the app closes mid-edit, opening the
 * same editor again (same `key`) brings the draft back.
 */
type DraftState = {
  draft: { key: string; workout: Workout } | null;
  save: (key: string, workout: Workout) => void;
  clear: () => void;
};

export const useWorkoutDraftStore = create<DraftState>()(
  persist(
    (set) => ({
      draft: null,
      save: (key, workout) => set({ draft: { key, workout } }),
      clear: () => set({ draft: null }),
    }),
    { name: 'thunder.workout-draft.v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
