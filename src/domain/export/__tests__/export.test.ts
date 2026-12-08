import {
  buildExportFiles,
  type ExportData,
  exportArchiveName,
  runFileName,
  slugify,
} from '../archive';
import { buildGpx, escapeXml, type TrackPoint } from '../gpx';

const points: TrackPoint[] = [
  { lat: -23.55, lon: -46.63, altitude: 760, time: '2026-11-25T09:00:00Z', segment: 0 },
  { lat: -23.5499, lon: -46.6299, altitude: null, time: '2026-11-25T09:00:05Z', segment: 0 },
  { lat: -23.54, lon: -46.62, altitude: 761.25, time: '2026-11-25T09:02:00Z', segment: 1 },
];

describe('buildGpx', () => {
  const gpx = buildGpx({
    title: 'Corrida <matinal> & "rápida"',
    description: 'Com a Ana',
    startedAt: '2026-11-25T09:00:00Z',
    points,
  });

  it('writes a GPX 1.1 running track with one segment per stretch', () => {
    expect(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(gpx).toContain(
      '<gpx version="1.1" creator="Thunder" xmlns="http://www.topografix.com/GPX/1/1">',
    );
    expect(gpx).toContain('<type>running</type>');
    expect(gpx.match(/<trkseg>/g)).toHaveLength(2);
    expect(gpx.match(/<trkpt /g)).toHaveLength(3);
  });

  it('writes coordinates, altitude and time of each point', () => {
    expect(gpx).toContain(
      '<trkpt lat="-23.5500000" lon="-46.6300000"><ele>760.0</ele><time>2026-11-25T09:00:00.000Z</time></trkpt>',
    );
    // Missing altitude: no <ele>.
    expect(gpx).toContain(
      '<trkpt lat="-23.5499000" lon="-46.6299000"><time>2026-11-25T09:00:05.000Z</time></trkpt>',
    );
  });

  it('escapes the title and description', () => {
    expect(gpx).toContain('<name>Corrida &lt;matinal&gt; &amp; &quot;rápida&quot;</name>');
    expect(gpx).toContain('<desc>Com a Ana</desc>');
  });

  it('skips invalid coordinates and points without time stay valid', () => {
    const out = buildGpx({
      title: 'x',
      startedAt: '2026-11-25T09:00:00Z',
      points: [
        { lat: Number.NaN, lon: 0, altitude: null, time: null, segment: 0 },
        { lat: 95, lon: 0, altitude: null, time: null, segment: 0 },
        { lat: 1, lon: 2, altitude: null, time: null, segment: 0 },
      ],
    });
    expect(out.match(/<trkpt /g)).toHaveLength(1);
    expect(out).toContain('<trkpt lat="1.0000000" lon="2.0000000"></trkpt>');
  });

  it('removes characters XML does not allow', () => {
    expect(escapeXml('a\u0001b\tc')).toBe('ab\tc');
  });
});

describe('file names', () => {
  it('slugifies titles without accents', () => {
    expect(slugify('Corrida matinal — Ibirapuera!')).toBe('corrida-matinal-ibirapuera');
    expect(slugify('!!!')).toBe('corrida');
  });

  it('names each run by local date and title, without repeating names', () => {
    const used = new Set<string>();
    const run = { startedAt: new Date(2026, 10, 25, 9).toISOString(), title: 'Treino' };
    expect(runFileName(run, used)).toBe('corridas/2026-11-25-treino.gpx');
    expect(runFileName(run, used)).toBe('corridas/2026-11-25-treino-2.gpx');
  });

  it('names the archive by the local date', () => {
    expect(exportArchiveName(new Date(2026, 11, 8, 23, 59))).toBe(
      'thunder-meus-dados-2026-12-08.zip',
    );
  });
});

describe('buildExportFiles', () => {
  const base: ExportData = {
    profile: { full_name: 'Ana', weight_kg: 60 },
    runs: [
      {
        id: 'r1',
        title: 'Corrida matinal',
        description: null,
        startedAt: new Date(2026, 10, 25, 9).toISOString(),
        distance_m: 5000,
      },
      {
        id: 'r2',
        title: 'Esteira',
        description: null,
        startedAt: new Date(2026, 10, 26, 9).toISOString(),
        distance_m: 3000,
      },
    ],
    trainingPlans: [{ id: 'p1' }],
    savedWorkouts: [{ id: 'w1' }],
    generatedWorkouts: [{ id: 'g1', request: { type: 'easy', pains: [{ region: 'knee' }] } }],
    achievements: [],
    termsAcceptances: [],
    health: null,
  };
  const tracks = new Map([['r1', points]]);
  const NOW = new Date(2026, 11, 8, 10);

  it('writes the JSON, the guide and one GPX per run with a track', () => {
    const files = buildExportFiles(base, tracks, NOW);
    expect(Object.keys(files).sort()).toEqual(
      ['LEIA-ME.txt', 'corridas/2026-11-25-corrida-matinal.gpx', 'dados.json'].sort(),
    );
    const json = JSON.parse(files['dados.json']!);
    expect(json).toMatchObject({
      format: 'thunder-export',
      version: 1,
      profile: { full_name: 'Ana' },
    });
    expect(json.runs.map((r: { gpx_file: string | null }) => r.gpx_file)).toEqual([
      'corridas/2026-11-25-corrida-matinal.gpx',
      null,
    ]);
    expect(json.training_plans).toEqual([{ id: 'p1' }]);
    expect(json.saved_workouts).toEqual([{ id: 'w1' }]);
  });

  it('leaves health data out without consent, pains in workout requests included', () => {
    const files = buildExportFiles(base, tracks, NOW);
    const json = JSON.parse(files['dados.json']!);
    expect(json.health).toBeUndefined();
    expect(json.generated_workouts).toEqual([{ id: 'g1', request: { type: 'easy' } }]);
    expect(files['LEIA-ME.txt']).toContain('Dados de saúde não foram incluídos');
    expect(files['dados.json']).not.toContain('knee');
  });

  it('includes health data with consent', () => {
    const health = {
      pains: [{ region: 'knee' }],
      anamnese: [{ par_q_risk: false }],
      runFeedback: [],
    };
    const files = buildExportFiles({ ...base, health }, tracks, NOW);
    const json = JSON.parse(files['dados.json']!);
    expect(json.health).toEqual({
      pains: health.pains,
      anamnese: health.anamnese,
      run_feedback: [],
    });
    expect(json.generated_workouts[0].request.pains).toEqual([{ region: 'knee' }]);
    expect(files['LEIA-ME.txt']).toContain('você autorizou');
  });
});
