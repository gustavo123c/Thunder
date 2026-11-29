import palette from './palette';

export type ColorSchemeName = 'light' | 'dark';

/** Theme-independent colors. Themed neutrals come from `useThemeColors()`. */
export const colors = {
  /** The single brand accent, sports orange #FC4C02. */
  brand: palette.brand,
  bolt: palette.bolt,
  onBolt: palette.onBolt,
  success: palette.success,
  danger: palette.danger,
  info: palette.info,
} as const;

export type ThemeColors = {
  scheme: ColorSchemeName;
  isDark: boolean;
  ink: typeof palette.inkDark;
  /**
   * Accent for text/icons on surfaces (links, active tab): the brand orange, a darker
   * shade in light mode so small text keeps 4.5:1 contrast on white.
   */
  accent: string;
  hairline: string;
  /** Subtle gradient for highlight cards (streak, main goal). */
  highlightGradient: readonly [string, string, string];
  /** Profile cover. */
  bannerGradient: readonly [string, string, string];
};

export const themes: Record<ColorSchemeName, ThemeColors> = {
  light: {
    scheme: 'light',
    isDark: false,
    ink: palette.inkLight,
    accent: palette.brandText,
    hairline: palette.hairlineLight,
    highlightGradient: ['#FFFFFF', '#FFFFFF', '#FFFFFF'],
    bannerGradient: ['#F7F8FA', '#F7F8FA', '#F7F8FA'],
  },
  dark: {
    scheme: 'dark',
    isDark: true,
    ink: palette.inkDark,
    accent: palette.brand,
    hairline: palette.hairlineDark,
    highlightGradient: ['#17181B', '#17181B', '#17181B'],
    bannerGradient: ['#0E0F11', '#0E0F11', '#0E0F11'],
  },
};

/** Route line colors used on maps (live tracking and post-run summary). */
export const mapColors = {
  route: palette.brand,
  routeOutline: '#FFFFFF',
  start: palette.success,
  finish: palette.danger,
} as const;
