import { shouldPushLockScreen } from '../lock-screen';

const last = { key: '1:running', text: 'Tiro 1 de 6 · faltam 1:00', at: 10_000 };

describe('shouldPushLockScreen', () => {
  it('pushes the first content', () => {
    expect(shouldPushLockScreen(null, { key: '0:running', text: 'a' }, 0)).toBe(true);
  });

  it('waits the minimum interval between text updates', () => {
    const next = { key: '1:running', text: 'Tiro 1 de 6 · faltam 0:58' };
    expect(shouldPushLockScreen(last, next, 12_000)).toBe(false);
    expect(shouldPushLockScreen(last, next, 15_000)).toBe(true);
  });

  it('skips identical text and pushes step or status changes at once', () => {
    expect(shouldPushLockScreen(last, { key: last.key, text: last.text }, 60_000)).toBe(false);
    expect(shouldPushLockScreen(last, { key: '2:running', text: 'x' }, 10_500)).toBe(true);
    expect(shouldPushLockScreen(last, { key: '1:paused', text: 'x' }, 10_500)).toBe(true);
  });
});
