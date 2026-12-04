import { modalTransition, stackTransition, tabTransition } from '../transitions';

it('uses direction-aware native transitions', () => {
  expect(stackTransition(false).animation).toBe('ios_from_right');
  expect(modalTransition(false)).toMatchObject({
    presentation: 'modal',
    animation: 'slide_from_bottom',
  });
  expect(tabTransition(false).animation).toBe('shift');
});

it('falls back to fades when the OS asks for reduced motion', () => {
  expect(stackTransition(true).animation).toBe('fade');
  expect(modalTransition(true).animation).toBe('fade');
  expect(tabTransition(true).animation).toBe('fade');
});
