import { initialCueState, nextCues, stepAt } from '../voice-cues';

const steps = [
  { title: 'Aquecimento', minutes: 5 },
  { title: 'Tiros de 400 m', minutes: 20 },
  { title: 'Desaquecimento', minutes: 5 },
];

test('finds the running step by elapsed time', () => {
  expect(stepAt(steps, 0)).toBe(0);
  expect(stepAt(steps, 299)).toBe(0);
  expect(stepAt(steps, 300)).toBe(1);
  expect(stepAt(steps, 1500)).toBe(2);
  expect(stepAt(steps, 1800)).toBe(3);
});

test('a new run announces the first step, each km, each step change and the end', () => {
  let state = initialCueState({ activeTimeS: 0, lapPacesSPerKm: [] }, steps);
  const at = (activeTimeS: number, laps: number[]) => {
    const result = nextCues(state, { activeTimeS, lapPacesSPerKm: laps }, steps);
    state = result.state;
    return result.cues.map((c) => c.kind);
  };
  expect(at(0, [])).toEqual(['step']);
  expect(at(60, [])).toEqual([]);
  expect(at(320, [310])).toEqual(['lap', 'step']);
  expect(at(330, [310])).toEqual([]);
  expect(at(1500, [310, 300, 290])).toEqual(['lap', 'step']);
  expect(at(1800, [310, 300, 290, 320])).toEqual(['lap', 'workout_done']);
  expect(at(1900, [310, 300, 290, 320])).toEqual([]);
});

test('without a workout only kilometers are announced', () => {
  const state = initialCueState({ activeTimeS: 0, lapPacesSPerKm: [] }, []);
  const { cues } = nextCues(state, { activeTimeS: 330, lapPacesSPerKm: [330] }, []);
  expect(cues).toEqual([{ kind: 'lap', km: 1, lapPaceSPerKm: 330, activeTimeS: 330 }]);
});

test('a resumed run does not replay old cues', () => {
  const input = { activeTimeS: 900, lapPacesSPerKm: [300, 305] };
  const state = initialCueState(input, steps);
  expect(nextCues(state, input, steps).cues).toEqual([]);
});

test('a GPS catch-up of several km speaks only the latest', () => {
  const state = initialCueState({ activeTimeS: 0, lapPacesSPerKm: [] }, []);
  const { cues } = nextCues(state, { activeTimeS: 700, lapPacesSPerKm: [340, 350] }, []);
  expect(cues).toEqual([{ kind: 'lap', km: 2, lapPaceSPerKm: 350, activeTimeS: 700 }]);
});
