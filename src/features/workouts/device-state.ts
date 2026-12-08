import { useActiveWorkoutStore } from './active-workout.store';
import { useWorkoutDraftStore } from './store/workout-draft.store';

/**
 * Forgets the workout state kept on the device that is not keyed by account (the started
 * workout and the editor draft), so the next account to sign in starts clean.
 * The training outbox is keyed by user id and stays until that user syncs it.
 */
export function clearWorkoutDeviceState(): void {
  useActiveWorkoutStore.getState().clear();
  useWorkoutDraftStore.getState().clear();
  // Also drop what is on disk, in case the stores had not been rehydrated yet.
  void useActiveWorkoutStore.persist.clearStorage();
  void useWorkoutDraftStore.persist.clearStorage();
}
