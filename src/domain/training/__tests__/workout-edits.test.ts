import {
  addNode,
  canMove,
  defaultRepeat,
  defaultStep,
  duplicateNode,
  findStep,
  moveNode,
  removeNode,
  setRepeatCount,
  updateStep,
} from '../workout-edits';
import {
  isRepeat,
  STEP_KINDS,
  validateWorkout,
  type Workout,
  workoutFromTemplate,
} from '../workout-model';

function ids(prefix = 'n') {
  let n = 0;
  return () => `${prefix}${++n}`;
}

// warm-up (id2), repeat (id3: id4 interval, id5 recovery), cool-down (id6)
const base = (): Workout => workoutFromTemplate('intervals', ids('id'));

describe('workout edits', () => {
  it('gives valid defaults for every step kind and for a repeat block', () => {
    for (const kind of STEP_KINDS) {
      const workout: Workout = {
        id: 'w',
        title: 'T',
        sessionType: null,
        nodes: [defaultStep(kind, ids())],
      };
      expect(validateWorkout(workout)).toEqual([]);
    }
    const block = defaultRepeat(ids());
    expect(block.count).toBe(4);
    expect(block.steps.map((s) => s.kind)).toEqual(['interval', 'recovery']);
  });

  it('updates a step inside a block and drops a generated name on kind change', () => {
    const labelled = updateStep(base(), 'id4', { label: 'Subida' });
    expect(findStep(labelled, 'id4')!.label).toBe('Subida');
    const next = updateStep(labelled, 'id4', {
      kind: 'run',
      duration: { type: 'time', seconds: 90 },
    });
    expect(findStep(next, 'id4')).toEqual({
      id: 'id4',
      kind: 'run',
      duration: { type: 'time', seconds: 90 },
      target: { type: 'effort', level: 8 },
    });
  });

  it('removes, duplicates and moves steps and blocks', () => {
    const workout = base();
    expect(removeNode(workout, 'id6').nodes.map((n) => n.id)).toEqual(['id2', 'id3']);
    const block = removeNode(workout, 'id5').nodes[1]!;
    expect(isRepeat(block) && block.steps.map((s) => s.id)).toEqual(['id4']);

    const duplicated = duplicateNode(workout, 'id3', ids('c'));
    expect(duplicated.nodes.map((n) => n.id)).toEqual(['id2', 'id3', 'c1', 'id6']);
    const copy = duplicated.nodes[2]!;
    expect(isRepeat(copy) && copy.steps.map((s) => s.id)).toEqual(['c2', 'c3']);

    expect(moveNode(workout, 'id6', -1).nodes.map((n) => n.id)).toEqual(['id2', 'id6', 'id3']);
    expect(moveNode(workout, 'id2', -1)).toEqual(workout);
    const swapped = moveNode(workout, 'id5', -1).nodes[1]!;
    expect(isRepeat(swapped) && swapped.steps.map((s) => s.id)).toEqual(['id5', 'id4']);
    expect(canMove(workout, 'id2')).toEqual({ up: false, down: true });
    expect(canMove(workout, 'id5')).toEqual({ up: true, down: false });
  });

  it('adds steps and blocks, never a block inside a block', () => {
    const workout = base();
    const step = defaultStep('run', ids('a'));
    expect(addNode(workout, step).nodes.at(-1)).toBe(step);
    const inBlock = addNode(workout, step, 'id3').nodes[1]!;
    expect(isRepeat(inBlock) && inBlock.steps.at(-1)).toBe(step);
    expect(addNode(workout, defaultRepeat(ids('b')), 'id3')).toBe(workout);
  });

  it('changes how many times a block repeats', () => {
    const next = setRepeatCount(base(), 'id3', 8);
    expect(isRepeat(next.nodes[1]!) && next.nodes[1].count).toBe(8);
  });
});
