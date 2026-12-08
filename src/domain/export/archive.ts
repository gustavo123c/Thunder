/**
 * What goes into "Exportar meus dados" (LGPD, data portability): one JSON file with the
 * account's data, one GPX per run and a short pt-BR guide. The app builds it on the
 * device; nothing is sent anywhere until the runner shares or saves the file.
 *
 * Health data (pains, health questionnaire, post-run feedback) is included only when the
 * runner allowed its use; without consent, pains are also removed from the saved
 * workout requests.
 */
import { buildGpx, type TrackPoint } from './gpx';

export const EXPORT_FORMAT_VERSION = 1;

export type ExportRun = {
  id: string;
  title: string;
  description: string | null;
  startedAt: string;
  [field: string]: unknown;
};

export type ExportHealth = {
  pains: unknown[];
  anamnese: unknown[];
  runFeedback: unknown[];
};

export type ExportData = {
  profile: Record<string, unknown> | null;
  runs: ExportRun[];
  trainingPlans: unknown[];
  savedWorkouts: unknown[];
  generatedWorkouts: unknown[];
  achievements: unknown[];
  termsAcceptances: unknown[];
  /** Null without health consent: nothing of it is fetched or written. */
  health: ExportHealth | null;
};

/** Track of each run by id; runs without any point get no GPX. */
export type ExportTracks = ReadonlyMap<string, readonly TrackPoint[]>;

/** "Corrida matinal!" → "corrida-matinal". */
export function slugify(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'corrida';
}

function localDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "thunder-meus-dados-2026-12-08.zip". */
export function exportArchiveName(now: Date): string {
  return `thunder-meus-dados-${localDate(now.toISOString())}.zip`;
}

/** "corridas/2026-12-07-corrida-matinal.gpx", with -2, -3… when names repeat. */
export function runFileName(
  run: Pick<ExportRun, 'startedAt' | 'title'>,
  used: Set<string>,
): string {
  const base = `corridas/${localDate(run.startedAt)}-${slugify(run.title)}`;
  let name = `${base}.gpx`;
  for (let n = 2; used.has(name); n += 1) name = `${base}-${n}.gpx`;
  used.add(name);
  return name;
}

/** Saved workout requests keep the pains of that day; without consent they are left out. */
function withoutPains(row: unknown): unknown {
  if (typeof row !== 'object' || row === null) return row;
  const { request, ...rest } = row as { request?: unknown };
  if (typeof request !== 'object' || request === null) return row;
  const { pains: _pains, ...cleanRequest } = request as Record<string, unknown>;
  return { ...rest, request: cleanRequest };
}

const README = (health: boolean) =>
  [
    'Seus dados do Thunder',
    '',
    'dados.json: perfil, corridas (resumo), planos de treino, treinos salvos, treinos gerados,',
    'medalhas e aceites dos Termos de Uso.',
    health
      ? 'Também traz seus dados de saúde (dores, questionário de saúde e avaliações pós-treino), porque você autorizou o uso deles.'
      : 'Dados de saúde não foram incluídos: você não autorizou o uso deles no app.',
    '',
    'corridas/: um arquivo GPX por corrida com trajeto, que pode ser aberto no Strava, Garmin',
    'Connect, Google Earth e na maioria dos apps de corrida.',
    '',
    'Este arquivo foi gerado no seu celular. Guarde-o em um lugar seguro: ele contém seus',
    'trajetos e dados pessoais.',
    '',
  ].join('\n');

/** Path → text content of every file in the archive. */
export function buildExportFiles(
  data: ExportData,
  tracks: ExportTracks,
  now: Date,
): Record<string, string> {
  const used = new Set<string>();
  const files: Record<string, string> = {};
  const runs = data.runs.map((run) => {
    // startedAt is the app's copy of started_at; the JSON keeps the database fields only.
    const { startedAt: _startedAt, ...row } = run;
    const points = tracks.get(run.id) ?? [];
    if (points.length === 0) return { ...row, gpx_file: null };
    const name = runFileName(run, used);
    files[name] = buildGpx({
      title: run.title,
      description: run.description,
      startedAt: run.startedAt,
      points,
    });
    return { ...row, gpx_file: name };
  });

  const json = {
    format: 'thunder-export',
    version: EXPORT_FORMAT_VERSION,
    generated_at: now.toISOString(),
    profile: data.profile,
    runs,
    training_plans: data.trainingPlans,
    saved_workouts: data.savedWorkouts,
    generated_workouts: data.health
      ? data.generatedWorkouts
      : data.generatedWorkouts.map(withoutPains),
    achievements: data.achievements,
    terms_acceptances: data.termsAcceptances,
    ...(data.health
      ? {
          health: {
            pains: data.health.pains,
            anamnese: data.health.anamnese,
            run_feedback: data.health.runFeedback,
          },
        }
      : {}),
  };

  return {
    'LEIA-ME.txt': README(data.health !== null),
    'dados.json': `${JSON.stringify(json, null, 2)}\n`,
    ...files,
  };
}
