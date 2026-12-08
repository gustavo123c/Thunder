/**
 * Body regions for the pain map. IDs mirror the pain_logs.region CHECK constraint.
 * `bilateral` regions are recorded per side (left/right); the rest use 'center'.
 */

export const BODY_REGIONS = [
  'neck',
  'trapezius',
  'shoulder',
  'upper_back',
  'chest',
  'biceps',
  'triceps',
  'elbow',
  'forearm',
  'wrist',
  'lower_back',
  'abdomen',
  'obliques',
  'hip',
  'glute',
  'groin',
  'quadriceps',
  'hamstring',
  'it_band',
  'knee',
  'shin',
  'calf',
  'ankle',
  'achilles',
  'foot',
] as const;

export type BodyRegion = (typeof BODY_REGIONS)[number];
export const BODY_SIDES = ['left', 'right', 'center'] as const;
export type BodySide = (typeof BODY_SIDES)[number];
export type BodyView = 'front' | 'back';

type RegionInfo = {
  label: string;
  /** Grammatical gender of the label's head noun ("o joelho", "a panturrilha"). */
  gender: 'masculine' | 'feminine';
  bilateral: boolean;
  /** Region of the legs/feet: matters most for running load. */
  lowerLimb: boolean;
  /** Views of the anatomy map where the region can be tapped ([] = list only). */
  views: readonly BodyView[];
};

export const REGION_INFO: Record<BodyRegion, RegionInfo> = {
  neck: {
    label: 'Pescoço',
    gender: 'masculine',
    bilateral: false,
    lowerLimb: false,
    views: ['front', 'back'],
  },
  trapezius: {
    label: 'Trapézio',
    gender: 'masculine',
    bilateral: false,
    lowerLimb: false,
    views: ['front', 'back'],
  },
  shoulder: {
    label: 'Ombro',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: false,
    views: ['front', 'back'],
  },
  upper_back: {
    label: 'Parte superior das costas',
    gender: 'feminine',
    bilateral: false,
    lowerLimb: false,
    views: ['back'],
  },
  chest: {
    label: 'Peito',
    gender: 'masculine',
    bilateral: false,
    lowerLimb: false,
    views: ['front'],
  },
  biceps: {
    label: 'Bíceps',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: false,
    views: ['front'],
  },
  triceps: {
    label: 'Tríceps',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: false,
    views: ['front', 'back'],
  },
  elbow: { label: 'Cotovelo', gender: 'masculine', bilateral: true, lowerLimb: false, views: [] },
  forearm: {
    label: 'Antebraço',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: false,
    views: ['front', 'back'],
  },
  wrist: {
    label: 'Punho e mão',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: false,
    views: ['front', 'back'],
  },
  lower_back: {
    label: 'Lombar',
    gender: 'feminine',
    bilateral: false,
    lowerLimb: false,
    views: ['back'],
  },
  abdomen: {
    label: 'Abdômen',
    gender: 'masculine',
    bilateral: false,
    lowerLimb: false,
    views: ['front'],
  },
  obliques: {
    label: 'Oblíquo',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: false,
    views: ['front'],
  },
  hip: { label: 'Quadril', gender: 'masculine', bilateral: true, lowerLimb: true, views: [] },
  glute: {
    label: 'Glúteo',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: true,
    views: ['back'],
  },
  groin: {
    label: 'Virilha e adutores',
    gender: 'feminine',
    bilateral: false,
    lowerLimb: true,
    views: ['front', 'back'],
  },
  quadriceps: {
    label: 'Coxa (frente)',
    gender: 'feminine',
    bilateral: true,
    lowerLimb: true,
    views: ['front'],
  },
  hamstring: {
    label: 'Posterior da coxa',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: true,
    views: ['back'],
  },
  // Outer thigh, hip to knee. Tappable on the 3D body; list-only on the 2D map.
  it_band: {
    label: 'Banda iliotibial',
    gender: 'feminine',
    bilateral: true,
    lowerLimb: true,
    views: [],
  },
  knee: {
    label: 'Joelho',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: true,
    views: ['front'],
  },
  shin: { label: 'Canela', gender: 'feminine', bilateral: true, lowerLimb: true, views: ['front'] },
  calf: {
    label: 'Panturrilha',
    gender: 'feminine',
    bilateral: true,
    lowerLimb: true,
    views: ['back'],
  },
  ankle: {
    label: 'Tornozelo',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: true,
    views: ['front'],
  },
  achilles: {
    label: 'Tendão de Aquiles',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: true,
    views: ['back'],
  },
  foot: {
    label: 'Pé',
    gender: 'masculine',
    bilateral: true,
    lowerLimb: true,
    views: ['front', 'back'],
  },
};

export type PainLevel = 'mild' | 'moderate' | 'severe';

/** Intensity presets offered in the UI (stored as 1–10). */
export const PAIN_PRESETS: Record<PainLevel, { intensity: number; label: string }> = {
  mild: { intensity: 3, label: 'Leve' },
  moderate: { intensity: 6, label: 'Moderada' },
  severe: { intensity: 9, label: 'Intensa' },
};

export function painLevel(intensity: number): PainLevel {
  if (intensity >= 7) return 'severe';
  if (intensity >= 4) return 'moderate';
  return 'mild';
}

export type PainEntry = { region: BodyRegion; side: BodySide; intensity: number };

/** "Joelho esquerdo", "Lombar". */
export function describeRegion(region: BodyRegion, side: BodySide): string {
  const { label } = REGION_INFO[region];
  if (side === 'center') return label;
  const feminine = REGION_INFO[region].gender === 'feminine';
  if (label === 'Punho e mão') return `Punho e mão ${side === 'left' ? 'esquerdos' : 'direitos'}`;
  const sideLabel =
    side === 'left' ? (feminine ? 'esquerda' : 'esquerdo') : feminine ? 'direita' : 'direito';
  return label === 'Coxa (frente)' ? `Coxa ${sideLabel} (frente)` : `${label} ${sideLabel}`;
}
