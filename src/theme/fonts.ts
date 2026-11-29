import {
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
} from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';

/**
 * Brand fonts (Inter, SIL OFL 1.1) for titles, numbers and labels, keyed by the names used
 * in tailwind.config.js. Body text keeps the system font (SF Pro / Roboto).
 */
export const BRAND_FONTS = {
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
};

/** True once the fonts are ready — or failed to load (the system font is used then). */
export function useBrandFonts(): boolean {
  const [loaded, error] = useFonts(BRAND_FONTS);
  return loaded || error !== null;
}
