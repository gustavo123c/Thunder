import { render, screen, userEvent } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Text } from 'react-native';

import { PressableScale } from '../PressableScale';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

it('presses through and fires the requested haptic', async () => {
  const onPress = jest.fn();
  await render(
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Salvar"
      haptics="selection"
      onPress={onPress}
    >
      <Text>Salvar</Text>
    </PressableScale>,
  );
  await userEvent.setup().press(screen.getByRole('button', { name: 'Salvar' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it('does nothing when disabled', async () => {
  const onPress = jest.fn();
  await render(
    <PressableScale accessibilityRole="button" accessibilityLabel="Ok" disabled onPress={onPress}>
      <Text>Ok</Text>
    </PressableScale>,
  );
  await userEvent.setup().press(screen.getByRole('button', { name: 'Ok' }));
  expect(onPress).not.toHaveBeenCalled();
});
