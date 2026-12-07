import { render, renderHook, screen } from '@testing-library/react-native';

import type { RunStep } from '@/domain/run-session/workout-steps';
import { speak } from '@/services/speech/speech';

import { WorkoutStepBanner } from '../components/WorkoutStepBanner';
import { useWorkoutSteps } from '../hooks/useWorkoutSteps';

jest.mock('@/services/speech/speech', () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

const steps: RunStep[] = [
  { kind: 'warmup', name: 'Aquecimento', goal: { type: 'time', seconds: 600 }, estimateS: 600 },
  {
    kind: 'work',
    name: 'Tiro',
    rep: { index: 1, count: 6 },
    target: '4:30 /km',
    goal: { type: 'distance', meters: 400 },
    estimateS: 110,
  },
  {
    kind: 'recovery',
    name: 'Recuperação',
    how: 'trotando',
    goal: { type: 'time', seconds: 120 },
    estimateS: 120,
  },
];

type Props = { activeTimeS: number; distanceM: number; status: 'idle' | 'running' | 'paused' };

it('follows the steps, announcing each change', async () => {
  const { result, rerender } = await renderHook(
    ({ activeTimeS, distanceM, status }: Props) =>
      useWorkoutSteps(steps, { activeTimeS, distanceM }, status),
    { initialProps: { activeTimeS: 0, distanceM: 0, status: 'idle' } },
  );
  // Before starting: the first step as a preview.
  expect(result.current).toMatchObject({ preview: true, index: 0 });

  await rerender({ activeTimeS: 1, distanceM: 0, status: 'running' });
  expect(speak).toHaveBeenLastCalledWith('Aquecimento. 10 minutos.');

  await rerender({ activeTimeS: 601, distanceM: 1600, status: 'running' });
  expect(speak).toHaveBeenLastCalledWith('Tiro 1 de 6. 400 metros.');

  await rerender({ activeTimeS: 640, distanceM: 1750, status: 'running' });
  expect(result.current).toMatchObject({
    index: 1,
    remaining: { type: 'distance', meters: 250 },
    next: { name: 'Recuperação' },
  });

  await rerender({ activeTimeS: 690, distanceM: 2001, status: 'running' });
  expect(speak).toHaveBeenLastCalledWith('Recuperação. 2 minutos, trotando.');

  await rerender({ activeTimeS: 811, distanceM: 2200, status: 'running' });
  expect(speak).toHaveBeenLastCalledWith('Treino concluído. Finalize quando quiser.');
  expect(result.current?.done).toBe(true);

  await rerender({ activeTimeS: 0, distanceM: 0, status: 'idle' });
});

it('shows the current step, what is left and the next step in large type', async () => {
  await render(
    <WorkoutStepBanner
      steps={steps}
      state={{
        index: 1,
        step: steps[1]!,
        next: steps[2]!,
        remaining: { type: 'distance', meters: 230 },
        stepFraction: 0.4,
        overallFraction: 0.7,
        done: false,
        preview: false,
      }}
    />,
  );
  expect(screen.getByText('Tiro 1 de 6')).toBeOnTheScreen();
  expect(screen.getByTestId('workout-step-remaining')).toHaveTextContent('230 m');
  expect(screen.getByText('Recuperação · 2 min trotando')).toBeOnTheScreen();
  expect(screen.getByText('2/3')).toBeOnTheScreen();
  expect(screen.getByText('4:30 /km')).toBeOnTheScreen();
});
