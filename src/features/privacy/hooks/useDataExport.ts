import { useState } from 'react';

import { reportIssue } from '@/services/monitoring';

import { type ExportOutcome, type ExportProgress, exportMyData } from '../services/data-export';

export type DataExportState =
  { status: 'idle' } | { status: 'working'; progress: ExportProgress | null } | { status: 'error' };

/** Runs one export at a time and exposes its progress for the settings row. */
export function useDataExport(userId: string | null | undefined) {
  const [state, setState] = useState<DataExportState>({ status: 'idle' });

  async function start(): Promise<ExportOutcome | 'error' | null> {
    if (!userId || state.status === 'working') return null;
    setState({ status: 'working', progress: null });
    try {
      const outcome = await exportMyData(userId, (progress) =>
        setState({ status: 'working', progress }),
      );
      setState({ status: 'idle' });
      return outcome;
    } catch {
      reportIssue('Data export failed', { feature: 'data_export' });
      setState({ status: 'error' });
      return 'error';
    }
  }

  return { state, start };
}
