import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { unzipSync, strFromU8 } from 'fflate';
import { Alert } from 'react-native';

import type { ExportData } from '@/domain/export/archive';

import { fetchExportData, fetchRunTrack } from '../api/export.api';
import { DataExportRow } from '../components/DataExportRow';
import { exportMyData, zipFiles } from '../services/data-export';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../api/export.api', () => ({ fetchExportData: jest.fn(), fetchRunTrack: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const mockWritten: { name: string; bytes: Uint8Array }[] = [];
const mockDeletedDirs: string[] = [];
jest.mock('expo-file-system', () => {
  class Directory {
    name: string;
    constructor(_parent: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return true;
    }
    delete() {
      mockDeletedDirs.push(this.name);
    }
    create() {}
  }
  class File {
    dir: Directory;
    name: string;
    constructor(dir: Directory, name: string) {
      this.dir = dir;
      this.name = name;
    }
    get uri() {
      return `file:///cache/${this.dir.name}/${this.name}`;
    }
    create() {}
    async write(bytes: Uint8Array) {
      mockWritten.push({ name: this.name, bytes });
    }
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});

const run = (id: string, startedAt: string) => ({
  id,
  title: `Corrida ${id}`,
  startedAt,
  started_at: startedAt,
});

function data(runs = [run('r1', '2026-11-01T10:00:00Z'), run('r2', '2026-11-02T10:00:00Z')]) {
  return {
    profile: { id: 'u1', username: 'corredor' },
    runs,
    trainingPlans: [],
    savedWorkouts: [],
    generatedWorkouts: [],
    achievements: [],
    termsAcceptances: [],
    health: null,
  } as unknown as ExportData;
}

const point = (lat: number) => ({
  lat,
  lon: -46.6,
  altitude: null,
  time: '2026-11-01T10:00:00Z',
  segment: 0,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockWritten.length = 0;
  mockDeletedDirs.length = 0;
  jest.mocked(fetchExportData).mockResolvedValue(data());
  jest.mocked(fetchRunTrack).mockResolvedValue([point(-23.5), point(-23.51)]);
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
  jest.mocked(Sharing.shareAsync).mockResolvedValue(undefined);
});

it('zips the JSON and one GPX per run, replaces old exports and opens the share sheet', async () => {
  const progress: unknown[] = [];
  const outcome = await exportMyData(
    'u1',
    (p) => progress.push(p),
    new Date('2026-12-08T12:00:00Z'),
  );

  expect(outcome).toBe('shared');
  expect(fetchExportData).toHaveBeenCalledWith('u1');
  expect(fetchRunTrack).toHaveBeenCalledTimes(2);
  expect(progress).toEqual([
    { done: 0, total: 2 },
    { done: 1, total: 2 },
    { done: 2, total: 2 },
  ]);
  expect(mockDeletedDirs).toEqual(['data-export']);
  expect(mockWritten).toHaveLength(1);
  expect(mockWritten[0]!.name).toBe('thunder-meus-dados-2026-12-08.zip');

  const files = unzipSync(mockWritten[0]!.bytes);
  expect(Object.keys(files).sort()).toEqual([
    'LEIA-ME.txt',
    'corridas/2026-11-01-corrida-r1.gpx',
    'corridas/2026-11-02-corrida-r2.gpx',
    'dados.json',
  ]);
  expect(strFromU8(files['corridas/2026-11-01-corrida-r1.gpx']!)).toContain(
    '<trkpt lat="-23.5000000"',
  );
  expect(Sharing.shareAsync).toHaveBeenCalledWith(
    'file:///cache/data-export/thunder-meus-dados-2026-12-08.zip',
    expect.objectContaining({ mimeType: 'application/zip', UTI: 'public.zip-archive' }),
  );
});

it('reports when the device cannot share files', async () => {
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false);
  await expect(exportMyData('u1', () => {})).resolves.toBe('unavailable');
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
});

it('round-trips text through the zip', () => {
  const files = unzipSync(zipFiles({ 'a.txt': 'ação' }));
  expect(strFromU8(files['a.txt']!)).toBe('ação');
});

describe('DataExportRow', () => {
  it('shows the progress while exporting and is disabled until it ends', async () => {
    let release: (points: never[]) => void = () => {};
    jest.mocked(fetchExportData).mockResolvedValue(data([run('r1', '2026-11-01T10:00:00Z')]));
    jest
      .mocked(fetchRunTrack)
      .mockImplementation(() => new Promise((resolve) => (release = resolve)));
    await render(<DataExportRow userId="u1" />);

    await fireEvent.press(screen.getByTestId('data-export'));
    await waitFor(() => expect(screen.getByText('0 de 1 corridas')).toBeTruthy());
    expect(screen.getByText('Exportando…')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('data-export'));
    expect(fetchExportData).toHaveBeenCalledTimes(1);

    await act(async () => release([]));
    await waitFor(() => expect(screen.getByText('Exportar meus dados')).toBeTruthy());
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });

  it('explains a failure without losing anything', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(fetchExportData).mockRejectedValue(new Error('offline'));
    await render(<DataExportRow userId="u1" />);

    await fireEvent.press(screen.getByTestId('data-export'));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Não foi possível exportar', expect.any(String)),
    );
    expect(screen.getByText('Exportar meus dados')).toBeTruthy();
  });
});
