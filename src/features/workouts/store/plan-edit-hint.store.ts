import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** The edit-mode tip is shown this many times, then the runner knows the gestures. */
export const PLAN_EDIT_HINT_TIMES = 3;

type PlanEditHintState = {
  /** Times the plan was opened in edit mode (kept on the device). */
  seen: number;
  markSeen: () => void;
};

export const usePlanEditHintStore = create<PlanEditHintState>()(
  persist(
    (set) => ({
      seen: 0,
      markSeen: () => set((s) => ({ seen: s.seen + 1 })),
    }),
    { name: 'thunder.plan-edit-hint', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
