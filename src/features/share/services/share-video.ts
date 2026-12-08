/**
 * Route video for Reels (9:16, 1080×1920, 10 s): the share card is rendered at each state
 * of the timeline (`domain/share/route-video`), captured with react-native-view-shot and
 * encoded on the device by the native `ThunderRouteVideo` module. No server involved.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { planRouteVideo, ROUTE_VIDEO, type VideoFrame } from '@/domain/share/route-video';
import { encodeFramesToMp4 } from '@/services/video/route-video';

const VIDEO_DIR = 'route-video';
const VIDEO_NAME = 'thunder-corrida.mp4';

export type RouteVideoSteps = {
  /** Shows the card at this state and resolves once it is on screen. */
  showFrame: (frame: VideoFrame) => Promise<void>;
  /** Captures the card as it is now; returns a file URI. */
  capture: () => Promise<string>;
  /** 0 → 1. Capturing is most of the work, encoding the last part. */
  onProgress: (fraction: number) => void;
};

const CAPTURE_SHARE = 0.9;

function deleteQuietly(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A leftover frame in the cache is harmless; the OS clears it.
  }
}

export async function createRouteVideo(steps: RouteVideoSteps): Promise<string> {
  const plan = planRouteVideo();
  const dir = new Directory(Paths.cache, VIDEO_DIR);
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });

  const captured: string[] = [];
  try {
    for (const [index, frame] of plan.renders.entries()) {
      await steps.showFrame(frame);
      captured.push(await steps.capture());
      steps.onProgress(((index + 1) / plan.renders.length) * CAPTURE_SHARE);
    }
    const frames = plan.sequence.map((index) => captured[index]!);
    const uri = await encodeFramesToMp4(frames, new File(dir, VIDEO_NAME).uri, ROUTE_VIDEO);
    steps.onProgress(1);
    return uri;
  } finally {
    captured.forEach(deleteQuietly);
  }
}

export async function shareVideo(uri: string): Promise<'sheet' | 'unavailable'> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(uri, {
    mimeType: 'video/mp4',
    UTI: 'public.mpeg-4',
    dialogTitle: 'Compartilhar vídeo',
  });
  return 'sheet';
}
