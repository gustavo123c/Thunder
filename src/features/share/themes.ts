/**
 * Visual themes of the share card. Colors are fixed (not the app theme): the image looks
 * the same whoever opens it, in light or dark mode.
 */
export type ShareThemeId = 'storm' | 'night' | 'light' | 'photo' | 'sticker';

export type ShareFormat = 'story' | 'feed';

export type ShareTheme = {
  id: ShareThemeId;
  label: string;
  /** Background gradient (top-left → bottom-right); null for photo and sticker. */
  gradient: readonly [string, string, ...string[]] | null;
  /** Swatch of the theme chip. */
  swatch: string;
  text: string;
  muted: string;
  /** The bolt mark and the route. */
  accent: string;
  /** Fill of the small pills (workout, records). */
  pill: string;
  /** Text over a photo or a transparent background needs a shadow to stay readable. */
  shadow: boolean;
};

export const SHARE_THEMES: readonly ShareTheme[] = [
  {
    id: 'storm',
    label: 'Raio',
    gradient: ['#FF7A2E', '#FC4C02', '#B83400'],
    swatch: '#FC4C02',
    text: '#FFFFFF',
    muted: 'rgba(255,255,255,0.82)',
    accent: '#FFFFFF',
    pill: 'rgba(255,255,255,0.2)',
    shadow: false,
  },
  {
    id: 'night',
    label: 'Noite',
    gradient: ['#24262D', '#121317', '#0A0A0C'],
    swatch: '#121317',
    text: '#FFFFFF',
    muted: '#A1A1AA',
    accent: '#FC4C02',
    pill: 'rgba(252,76,2,0.18)',
    shadow: false,
  },
  {
    id: 'light',
    label: 'Claro',
    gradient: ['#FFFFFF', '#F7F8FA', '#ECEEF2'],
    swatch: '#F2F3F5',
    text: '#121212',
    muted: '#6B7280',
    accent: '#FC4C02',
    pill: 'rgba(252,76,2,0.1)',
    shadow: false,
  },
  {
    id: 'photo',
    label: 'Foto',
    gradient: null,
    swatch: '#6B7280',
    text: '#FFFFFF',
    muted: 'rgba(255,255,255,0.88)',
    accent: '#FFFFFF',
    pill: 'rgba(0,0,0,0.35)',
    shadow: true,
  },
  {
    id: 'sticker',
    label: 'Sticker',
    gradient: null,
    swatch: 'transparent',
    text: '#FFFFFF',
    muted: 'rgba(255,255,255,0.92)',
    accent: '#FFFFFF',
    pill: 'rgba(0,0,0,0.3)',
    shadow: true,
  },
];

export function shareTheme(id: ShareThemeId): ShareTheme {
  return SHARE_THEMES.find((theme) => theme.id === id) ?? SHARE_THEMES[0]!;
}

/** Layout size of the card (points) and the size of the exported image (pixels). */
export const CARD_SIZE: Record<ShareFormat, { width: number; height: number }> = {
  story: { width: 360, height: 640 },
  feed: { width: 360, height: 450 },
};

export const EXPORT_SIZE: Record<ShareFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  feed: { width: 1080, height: 1350 },
};
