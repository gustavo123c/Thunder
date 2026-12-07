import { render, screen, userEvent } from '@testing-library/react-native';

import { emptyWorkout } from '@/domain/training/workout-model';

import { WorkoutEditor } from '../components/editor/WorkoutEditor';
import { useWorkoutDraftStore } from '../store/workout-draft.store';

let n = 0;

const initial = () => emptyWorkout(() => `init-${++n}`);

beforeEach(() => {
  useWorkoutDraftStore.setState({ draft: null });
});

it('shows a live estimate that follows the steps', async () => {
  await render(
    <WorkoutEditor draftKey="new" initial={initial()} basePace={360} onSave={jest.fn()} />,
  );
  const user = userEvent.setup();
  const before = screen.getByTestId('workout-estimate').props.children as string;
  expect(before).toMatch(/^≈ 3\d min/);

  await user.press(screen.getByTestId('add-step'));
  // The new step opens in its sheet, ready to edit.
  expect(await screen.findByTestId('step-kind-run')).toBeTruthy();
  const after = screen.getByTestId('workout-estimate').props.children as string;
  expect(after).not.toBe(before);
  expect(after).toMatch(/^≈ 5\d min/);
});

it('starts from a template', async () => {
  await render(
    <WorkoutEditor
      draftKey="new"
      initial={initial()}
      basePace={null}
      showTemplates
      onSave={jest.fn()}
    />,
  );
  const user = userEvent.setup();
  await user.press(screen.getByTestId('template-intervals'));
  expect(screen.getByText('Repetir 6×')).toBeTruthy();
  expect(screen.getByDisplayValue('Intervalado')).toBeTruthy();
});

it('does not save an invalid workout and explains why', async () => {
  const onSave = jest.fn();
  await render(
    <WorkoutEditor draftKey="new" initial={initial()} basePace={null} onSave={onSave} />,
  );
  const user = userEvent.setup();

  await user.clear(screen.getByDisplayValue('Meu treino'));
  await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getAllByText('Dê um nome ao treino.').length).toBeGreaterThan(0);

  await user.type(screen.getByTestId('workout-title'), '  Tiros de terça  ');
  await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: 'Tiros de terça' }));
});

it('brings back an unsaved draft, and can discard it', async () => {
  const first = await render(
    <WorkoutEditor draftKey="saved:w1" initial={initial()} basePace={null} onSave={jest.fn()} />,
  );
  const user = userEvent.setup();
  await user.press(screen.getByTestId('add-repeat'));
  expect(useWorkoutDraftStore.getState().draft?.key).toBe('saved:w1');
  await first.unmount();

  await render(
    <WorkoutEditor draftKey="saved:w1" initial={initial()} basePace={null} onSave={jest.fn()} />,
  );
  expect(screen.getByText('Rascunho recuperado de uma edição anterior.')).toBeTruthy();
  expect(screen.getByText('Repetir 4×')).toBeTruthy();

  await user.press(screen.getByRole('button', { name: 'Descartar' }));
  expect(screen.queryByText('Repetir 4×')).toBeNull();
  expect(useWorkoutDraftStore.getState().draft).toBeNull();
});
