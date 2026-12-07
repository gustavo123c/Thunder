import { generateTrainingPlan } from '@/domain/training/training-plan';
import { workoutFromTemplate } from '@/domain/training/workout-model';

import { insertPlan, type SavedPlan, updatePlan } from '../api/plans.api';
import { deleteSavedWorkout, upsertSavedWorkout } from '../api/saved-workouts.api';
import { useTrainingOutbox } from '../store/training-outbox.store';
import { flushTrainingOutbox, hasPendingChanges, mergePlans, mergeSavedWorkouts } from '../sync';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/plans.api', () => ({ insertPlan: jest.fn(), updatePlan: jest.fn() }));
jest.mock('../api/saved-workouts.api', () => ({
  upsertSavedWorkout: jest.fn(),
  deleteSavedWorkout: jest.fn(),
}));

const U = 'user-1';
const plan = generateTrainingPlan({
  goal: 'complete_5k',
  level: 'beginner',
  weeks: 6,
  sessionsPerWeek: 3,
});
const server: SavedPlan = {
  id: 'p1',
  name: 'Plano 5 km',
  goal: 'complete_5k',
  startDate: '2026-12-07',
  plan,
  original: plan,
  completed: [],
  isActive: true,
  createdAt: '2026-12-07T10:00:00Z',
};
let n = 0;
const id = () => `id${++n}`;

beforeEach(() => {
  useTrainingOutbox.setState({ newPlans: {}, planPatches: {}, workouts: {} });
  jest.mocked(insertPlan).mockReset().mockResolvedValue(undefined);
  jest.mocked(updatePlan).mockReset().mockResolvedValue(undefined);
  jest.mocked(upsertSavedWorkout).mockReset().mockResolvedValue(undefined);
  jest.mocked(deleteSavedWorkout).mockReset().mockResolvedValue(undefined);
});

describe('training outbox', () => {
  it('keeps an edit on screen and queued while offline, then sends it', async () => {
    useTrainingOutbox.getState().queuePlanPatch(U, 'p1', { name: 'Rumo aos 5 km' });
    expect(mergePlans([server], U)[0]!.name).toBe('Rumo aos 5 km');

    jest.mocked(updatePlan).mockRejectedValueOnce(new Error('offline'));
    await expect(flushTrainingOutbox(U)).rejects.toThrow('offline');
    expect(hasPendingChanges(U)).toBe(true);

    await flushTrainingOutbox(U);
    expect(updatePlan).toHaveBeenLastCalledWith('p1', { name: 'Rumo aos 5 km' });
    expect(hasPendingChanges(U)).toBe(false);
  });

  it('merges successive edits into one patch', () => {
    const { queuePlanPatch } = useTrainingOutbox.getState();
    queuePlanPatch(U, 'p1', { name: 'A' });
    queuePlanPatch(U, 'p1', { startDate: '2026-12-14' });
    expect(useTrainingOutbox.getState().planPatches.p1!.patch).toEqual({
      name: 'A',
      startDate: '2026-12-14',
    });
  });

  it('shows a plan created offline as the active one and folds edits into it', async () => {
    const { queueNewPlan, queuePlanPatch } = useTrainingOutbox.getState();
    queueNewPlan(U, {
      id: 'p2',
      name: 'Meia',
      goal: 'complete_half',
      level: 'beginner',
      startDate: '2027-01-04',
      plan,
      original: null,
    });
    queuePlanPatch(U, 'p2', { name: 'Meia maratona' });
    const plans = mergePlans([server], U);
    expect(plans.map((p) => [p.id, p.isActive, p.name])).toEqual([
      ['p2', true, 'Meia maratona'],
      ['p1', false, 'Plano 5 km'],
    ]);
    await flushTrainingOutbox(U);
    expect(insertPlan).toHaveBeenCalledWith(U, expect.objectContaining({ name: 'Meia maratona' }));
    expect(updatePlan).not.toHaveBeenCalled();
  });

  it('does not drop an edit made while the previous one was being sent', async () => {
    let release: () => void = () => undefined;
    jest.mocked(updatePlan).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const { queuePlanPatch } = useTrainingOutbox.getState();
    queuePlanPatch(U, 'p1', { name: 'A' });
    const first = flushTrainingOutbox(U);
    await Promise.resolve();
    // A newer edit arrives while the first one is still in flight.
    jest.spyOn(Date, 'now').mockReturnValueOnce(Date.now() + 1000);
    queuePlanPatch(U, 'p1', { name: 'B' });
    const second = flushTrainingOutbox(U);
    release();
    await first;
    await second;
    expect(updatePlan).toHaveBeenLastCalledWith('p1', { name: 'B' });
    expect(hasPendingChanges(U)).toBe(false);
  });

  it('applies waiting saves and deletes to the saved workouts, favorites first', async () => {
    const a = workoutFromTemplate('tempo', id);
    const b = workoutFromTemplate('fartlek', id);
    const { queueWorkout } = useTrainingOutbox.getState();
    queueWorkout(b.id, { userId: U, op: 'save', workout: b, favorite: true, at: 1 });
    queueWorkout('gone', { userId: U, op: 'delete', at: 2 });
    const list = mergeSavedWorkouts(
      [
        { id: a.id, workout: a, favorite: false, updatedAt: '2026-12-01T00:00:00Z' },
        { id: 'gone', workout: a, favorite: false, updatedAt: '2026-12-02T00:00:00Z' },
      ],
      U,
    );
    expect(list.map((e) => e.id)).toEqual([b.id, a.id]);
    await flushTrainingOutbox(U);
    expect(upsertSavedWorkout).toHaveBeenCalledWith(U, { workout: b, favorite: true });
    expect(deleteSavedWorkout).toHaveBeenCalledWith('gone');
    expect(hasPendingChanges(U)).toBe(false);
  });

  it("never sends another user's changes", async () => {
    useTrainingOutbox.getState().queuePlanPatch('someone-else', 'p9', { name: 'X' });
    await flushTrainingOutbox(U);
    expect(updatePlan).not.toHaveBeenCalled();
  });
});
