import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { showToast, ToastHost } from '../Toast';

it('shows a confirmation and hides it after a moment', async () => {
  jest.useFakeTimers();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ToastHost />
    </SafeAreaProvider>,
  );
  await act(() => showToast('Plano criado'));
  expect(screen.getByText('Plano criado')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(3000));
  expect(screen.queryByText('Plano criado')).not.toBeOnTheScreen();
  jest.useRealTimers();
});
