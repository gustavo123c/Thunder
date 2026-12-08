// Importing this module registers the background location task (global scope).
import './services/recorder';

export { LockScreenSetting } from './components/LockScreenSetting';
export { PendingRunsBanner } from './components/PendingRunsBanner';
export { RecordView } from './components/RecordView';
export { RUNS_QUERY_KEY, useRunTrackingBootstrap } from './hooks/useRunTracking';
export { runRepository } from './services/recorder';
export { useRunSessionStore } from './store/run-session.store';
export type { StoredRun } from './types';
export { type FinishedRun, useFinishedRunStore } from './store/finished-run.store';
