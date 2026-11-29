import type { ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { useThemeColors } from '@/theme/theme';

type CardProps = {
  children: ReactNode;
  /** Kept for compatibility: every variant is the same quiet surface now. */
  variant?: 'surface' | 'highlight' | 'bib';
  /** Small label on top of the card, e.g. "#12 · Tiros 400 m". */
  tag?: string;
  /** Right side of the tag row (e.g. a "Recorde" badge). */
  tagRight?: ReactNode;
  className?: string;
};

/** Diffuse, barely-there shadow for the few surfaces that need to lift off the page. */
export function useSoftShadow(): ViewStyle {
  const theme = useThemeColors();
  return theme.isDark
    ? {}
    : {
        shadowColor: '#121212',
        shadowOpacity: 0.05,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 4 },
        elevation: 1,
      };
}

/** Small label above a card's content: uppercase, muted. */
export function BibTag({ children }: { children: string }) {
  return (
    <Text
      className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400"
      numberOfLines={1}
    >
      {children}
    </Text>
  );
}

/**
 * Raised surface for content that must stand apart (a workout sheet, a highlight).
 * Most sections should sit directly on the page instead — use hairlines to separate rows.
 */
export function Card({ children, tag, tagRight, className = '' }: CardProps) {
  const shadow = useSoftShadow();
  return (
    <View className={`rounded-2xl bg-ink-800 p-5 ${className}`} style={shadow}>
      {tag ? (
        <View className="mb-3 flex-row items-center justify-between">
          <BibTag>{tag}</BibTag>
          {tagRight}
        </View>
      ) : null}
      {children}
    </View>
  );
}
