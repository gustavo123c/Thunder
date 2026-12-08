import { render, screen } from '@testing-library/react-native';

import { Button } from '../Button';

it('puts flex-1 on the wrapper only, so the button keeps its height in a row', async () => {
  await render(
    <Button label="Continuar" onPress={() => undefined} className="flex-1" testID="b" />,
  );

  const button = screen.getByTestId('b');
  expect(String(button.props.className ?? '')).not.toMatch(/(^|\s)flex-1(\s|$)/);
  expect(String(button.props.className ?? '')).toMatch(/h-14/);
  expect(button.parent?.props.style).toEqual(expect.arrayContaining([{ flex: 1 }]));
});
