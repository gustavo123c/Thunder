import { oneOf, toJsonb } from '../db-values';

describe('oneOf', () => {
  const SIDES = ['left', 'right', 'center'] as const;

  it('keeps allowed values', () => {
    expect(oneOf('left', SIDES)).toBe('left');
  });

  it('turns unknown, null and undefined into null', () => {
    expect(oneOf('top', SIDES)).toBeNull();
    expect(oneOf(null, SIDES)).toBeNull();
    expect(oneOf(undefined, SIDES)).toBeNull();
  });
});

describe('toJsonb', () => {
  it('passes the object through unchanged', () => {
    const plan = { weeks: [] };
    expect(toJsonb(plan)).toBe(plan);
  });
});
