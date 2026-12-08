/**
 * "Exportar meus dados": reads the account's data, builds a zip on the device (JSON + one
 * GPX per run) and opens the system share sheet so the runner saves or sends it where
 * they want. Nothing is uploaded by the app.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { strToU8, zipSync } from 'fflate';

import { buildExportFiles, exportArchiveName } from '@/domain/export/archive';
import type { TrackPoint } from '@/domain/export/gpx';

import { fetchExportData, fetchRunTrack } from '../api/export.api';

export type ExportProgress = { done: number; total: number };

/** Runs whose tracks are read at the same time. */
const TRACK_CONCURRENCY = 4;
const EXPORT_DIR = 'data-export';

async function fetchTracks(
  runIds: readonly string[],
  onProgress: (progress: ExportProgress) => void,
): Promise<Map<string, TrackPoint[]>> {
  const tracks = new Map<string, TrackPoint[]>();
  let next = 0;
  let done = 0;
  onProgress({ done, total: runIds.length });
  async function worker() {
    while (next < runIds.length) {
      const id = runIds[next++]!;
      tracks.set(id, await fetchRunTrack(id));
      done += 1;
      onProgress({ done, total: runIds.length });
    }
  }
  await Promise.all(Array.from({ length: Math.min(TRACK_CONCURRENCY, runIds.length) }, worker));
  return tracks;
}

/** Zip bytes of the export files (text files only, compressed). */
export function zipFiles(files: Record<string, string>): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [path, text] of Object.entries(files)) entries[path] = strToU8(text);
  return zipSync(entries, { level: 6 });
}

/** Writes the zip to the app's cache, replacing earlier exports (they hold personal data). */
async function writeArchive(name: string, bytes: Uint8Array): Promise<string> {
  const dir = new Directory(Paths.cache, EXPORT_DIR);
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  const file = new File(dir, name);
  file.create();
  await file.write(bytes);
  return file.uri;
}

export type ExportOutcome = 'shared' | 'unavailable';

export async function exportMyData(
  userId: string,
  onProgress: (progress: ExportProgress) => void,
  now: Date = new Date(),
): Promise<ExportOutcome> {
  const data = await fetchExportData(userId);
  const tracks = await fetchTracks(
    data.runs.map((r) => r.id),
    onProgress,
  );
  const files = buildExportFiles(data, tracks, now);
  const uri = await writeArchive(exportArchiveName(now), zipFiles(files));
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(uri, {
    mimeType: 'application/zip',
    UTI: 'public.zip-archive',
    dialogTitle: 'Exportar meus dados',
  });
  return 'shared';
}
