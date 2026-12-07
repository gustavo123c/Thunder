import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type PlanSuggestionState = {
  /** Plan id → local date ("YYYY-MM-DD") before which no new suggestion is shown. */
  snoozedUntil: Record<string, string>;
  snooze: (planId: string, untilIso: string) => void;
};

/**
 * After the runner accepts or ignores a suggestion, the plan gets a week without new ones:
 * the card should not come back the next morning for the same reasons.
 */
export const usePlanSuggestionStore = create<PlanSuggestionState>()(
  persist(
    (set) => ({
      snoozedUntil: {},
      snooze: (planId, untilIso) =>
        set((state) => ({ snoozedUntil: { ...state.snoozedUntil, [planId]: untilIso } })),
    }),
    { name: 'thunder.plan-suggestion', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
