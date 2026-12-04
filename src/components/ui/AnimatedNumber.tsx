import { useEffect, useRef, useState } from 'react';
import { Text, type TextProps } from 'react-native';

import { useReduceMotion } from '@/theme/motion';

const COUNT_MS = 700;

type AnimatedNumberProps = Omit<TextProps, 'children'> & {
  value: number;
  /** Text for a value (default: whole number). Also used for the screen reader label. */
  format?: (value: number) => string;
  className?: string;
};

const wholeNumber = (value: number) => String(Math.round(value));

/**
 * A number that counts up (ease-out, ~0.7 s) when it appears or changes. Only the final
 * value is announced to screen readers; reduced motion shows it right away.
 */
export function AnimatedNumber({
  value,
  format = wholeNumber,
  className,
  style,
  ...props
}: AnimatedNumberProps) {
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    let frame = 0;
    if (reduceMotion) {
      frame = requestAnimationFrame(() => {
        current.current = value;
        setShown(value);
      });
      return () => cancelAnimationFrame(frame);
    }
    const from = current.current;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / COUNT_MS);
      const eased = 1 - (1 - t) ** 3;
      current.current = from + (value - from) * eased;
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  return (
    <Text
      {...props}
      accessibilityLabel={format(value)}
      className={className}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
    >
      {format(shown)}
    </Text>
  );
}
