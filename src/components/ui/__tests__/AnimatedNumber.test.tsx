import { render, screen } from '@testing-library/react-native';

import { AnimatedNumber } from '../AnimatedNumber';

it('counts up to the value and announces only the final value', async () => {
  await render(
    <AnimatedNumber testID="km" value={42.5} format={(n) => n.toFixed(1).replace('.', ',')} />,
  );
  expect(screen.getByTestId('km').props.accessibilityLabel).toBe('42,5');
  expect(await screen.findByText('42,5')).toBeOnTheScreen();
});
