/**
 * Thunder color palette — single source of truth.
 * Consumed by tailwind.config.js (CommonJS) and by TS code via `@/theme/tokens`.
 *
 * Neutrals (`ink`) are themed: class names such as `bg-ink-800` / `text-ink-50` keep their
 * role in both modes (surface / primary text) and resolve through CSS variables set at the
 * app root (see `src/theme/theme.ts`). The light scale is the default design.
 */
/** The one brand accent (sports orange): primary action, active state, records. Used sparingly. */
const BRAND = '#FC4C02';
const bolt = { 500: BRAND };

/** Role per step: 900 app background · 800 surface · 700 subtle fill · 600 strong border ·
 *  500 faint · 400 muted text (labels) · 300 secondary text · 100–50 primary text. */
const inkLight = {
  // Editorial off-white: the default look.
  50: '#121212',
  100: '#1F2328',
  200: '#374151',
  300: '#4B5563',
  400: '#6B7280',
  500: '#A3A9B3',
  600: '#D9DDE3',
  700: '#EEF0F3',
  800: '#FFFFFF',
  900: '#F7F8FA',
};

const inkDark = {
  // Neutral charcoal (no blue tint) for the optional dark mode.
  50: '#F5F5F6',
  100: '#E7E8EB',
  200: '#D2D4D8',
  300: '#B4B7BE',
  400: '#8B8F98',
  500: '#4A4D55',
  600: '#2E3035',
  700: '#202226',
  800: '#17181B',
  900: '#0E0F11',
};

module.exports = {
  bolt,
  inkDark,
  inkLight,
  brand: BRAND,
  hairlineDark: 'rgba(255, 255, 255, 0.08)',
  hairlineLight: 'rgba(18, 18, 18, 0.08)',
  /** Orange text on white needs a darker shade to reach 4.5:1 contrast. */
  brandText: '#C93A00',
  /** Text/icons on the orange fill — the same in both modes. */
  onBolt: '#FFFFFF',
  success: '#22C55E',
  danger: '#EF4444',
  info: '#38BDF8',
};
