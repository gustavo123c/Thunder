import type { ReactNode } from 'react';
import { Text } from 'react-native';

/**
 * Editorial type: titles and numbers in Inter (`font-display`, `font-mono*`), small
 * uppercase labels in Inter SemiBold, body text in the system font.
 */

type TextProps = { children: ReactNode; className?: string };

/** Screen title — Inter ExtraBold 30 px, tight. */
export function ScreenTitle({ children, className = '' }: TextProps) {
  return (
    <Text
      accessibilityRole="header"
      className={`font-display text-[30px] leading-[36px] tracking-[-0.6px] text-ink-50 ${className}`}
    >
      {children}
    </Text>
  );
}

/** Section title — 18 px, semibold. */
export function CardTitle({ children, className = '' }: TextProps) {
  return (
    <Text className={`text-lg font-semibold tracking-[-0.2px] text-ink-50 ${className}`}>
      {children}
    </Text>
  );
}

/** Small uppercase label above values and sections — 11 px, muted. */
export function Label({ children, className = '' }: TextProps) {
  return (
    <Text
      className={`font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400 ${className}`}
    >
      {children}
    </Text>
  );
}
