/**
 * Edits made in the workout editor, by step or block id: update, add, duplicate, move and
 * remove. Steps inside a repeat block are reached by their own id. Every function returns
 * a new workout.
 */
import {
  cloneNode,
  isRepeat,
  type RepeatBlock,
  type Workout,
  type WorkoutNode,
  type WorkoutStep,
  type WorkoutStepKind,
} from './workout-model';

/** Sensible starting values for a new step of each kind. */
export function defaultStep(kind: WorkoutStepKind, newId: () => string): WorkoutStep {
  switch (kind) {
    case 'warmup':
      return {
        id: newId(),
        kind,
        duration: { type: 'time', seconds: 600 },
        target: { type: 'effort', level: 3 },
      };
    case 'run':
      return {
        id: newId(),
        kind,
        duration: { type: 'time', seconds: 1200 },
        target: { type: 'effort', level: 4 },
      };
    case 'interval':
      return {
        id: newId(),
        kind,
        duration: { type: 'distance', meters: 400 },
        target: { type: 'effort', level: 8 },
      };
    case 'recovery':
      return {
        id: newId(),
        kind,
        duration: { type: 'time', seconds: 120 },
        target: { type: 'effort', level: 3 },
      };
    case 'cooldown':
      return {
        id: newId(),
        kind,
        duration: { type: 'time', seconds: 600 },
        target: { type: 'effort', level: 3 },
      };
  }
}

/** "4× (400 m tiro + 2 min recuperação)". */
export function defaultRepeat(newId: () => string): RepeatBlock {
  return {
    id: newId(),
    kind: 'repeat',
    count: 4,
    steps: [defaultStep('interval', newId), defaultStep('recovery', newId)],
  };
}

/** The step with this id, at the top level or inside a block. */
export function findStep(workout: Workout, id: string): WorkoutStep | null {
  for (const node of workout.nodes) {
    if (!isRepeat(node)) {
      if (node.id === id) return node;
    } else {
      const inner = node.steps.find((s) => s.id === id);
      if (inner) return inner;
    }
  }
  return null;
}

/** Applies `fn` to the list (top level or a block's steps) that holds `id`. */
function inContainer(
  workout: Workout,
  id: string,
  fn: <T extends WorkoutNode>(list: T[], index: number) => T[],
): Workout {
  const top = workout.nodes.findIndex((n) => n.id === id);
  if (top >= 0) return { ...workout, nodes: fn(workout.nodes, top) };
  return {
    ...workout,
    nodes: workout.nodes.map((node) => {
      if (!isRepeat(node)) return node;
      const index = node.steps.findIndex((s) => s.id === id);
      return index >= 0 ? { ...node, steps: fn(node.steps, index) } : node;
    }),
  };
}

export function updateStep(
  workout: Workout,
  id: string,
  patch: Partial<Omit<WorkoutStep, 'id'>>,
): Workout {
  return inContainer(workout, id, (list, index) =>
    list.map((node, i) => {
      if (i !== index || isRepeat(node)) return node;
      const next = { ...node, ...patch };
      // A kind change drops a name kept from a generated workout ("Subida").
      if (patch.kind && patch.kind !== node.kind) delete next.label;
      return next;
    }),
  );
}

export function setRepeatCount(workout: Workout, blockId: string, count: number): Workout {
  return {
    ...workout,
    nodes: workout.nodes.map((n) => (n.id === blockId && isRepeat(n) ? { ...n, count } : n)),
  };
}

export function removeNode(workout: Workout, id: string): Workout {
  return inContainer(workout, id, (list, index) => list.filter((_, i) => i !== index));
}

/** A copy (new ids) right after the original. */
export function duplicateNode(workout: Workout, id: string, newId: () => string): Workout {
  return inContainer(workout, id, (list, index) => [
    ...list.slice(0, index + 1),
    cloneNode(list[index]!, newId),
    ...list.slice(index + 1),
  ]);
}

/** Moves a step or block one place up (−1) or down (+1) inside its list. */
export function moveNode(workout: Workout, id: string, delta: -1 | 1): Workout {
  return inContainer(workout, id, (list, index) => {
    const target = index + delta;
    if (target < 0 || target >= list.length) return list;
    const next = [...list];
    [next[index], next[target]] = [next[target]!, next[index]!];
    return next;
  });
}

/** Whether a step or block can move up / down. */
export function canMove(workout: Workout, id: string): { up: boolean; down: boolean } {
  const top = workout.nodes.findIndex((n) => n.id === id);
  if (top >= 0) return { up: top > 0, down: top < workout.nodes.length - 1 };
  for (const node of workout.nodes) {
    if (!isRepeat(node)) continue;
    const index = node.steps.findIndex((s) => s.id === id);
    if (index >= 0) return { up: index > 0, down: index < node.steps.length - 1 };
  }
  return { up: false, down: false };
}

/** Adds a node at the end, or a step at the end of a block. */
export function addNode(workout: Workout, node: WorkoutNode, blockId?: string): Workout {
  if (!blockId) return { ...workout, nodes: [...workout.nodes, node] };
  if (isRepeat(node)) return workout; // no blocks inside blocks
  return {
    ...workout,
    nodes: workout.nodes.map((n) =>
      n.id === blockId && isRepeat(n) ? { ...n, steps: [...n.steps, node] } : n,
    ),
  };
}
