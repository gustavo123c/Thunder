/**
 * Adapter for the local native module `modules/route-video` (H.264 MP4 from image frames:
 * AVAssetWriter on iOS, MediaCodec + MediaMuxer on Android). The module only exists in
 * native builds made after it was added; in Expo Go and older builds `isAvailable` is
 * false and the app hides the "Gerar vídeo" action.
 */
import { requireOptionalNativeModule } from 'expo';

type RouteVideoNative = {
  encodeFrames(
    frames: string[],
    output: string,
    fps: number,
    width: number,
    height: number,
  ): Promise<string>;
};

function nativeModule(): RouteVideoNative | null {
  try {
    return requireOptionalNativeModule<RouteVideoNative>('ThunderRouteVideo');
  } catch {
    return null;
  }
}

export function isRouteVideoEncoderAvailable(): boolean {
  return nativeModule() !== null;
}

/**
 * Writes `frames` (file URIs, one per video frame; repeat a URI to hold a frame) to an MP4
 * at `output` and returns its file URI.
 */
export async function encodeFramesToMp4(
  frames: string[],
  output: string,
  options: { fps: number; width: number; height: number },
): Promise<string> {
  const native = nativeModule();
  if (!native) throw new Error('Route video encoder not available');
  return native.encodeFrames(frames, output, options.fps, options.width, options.height);
}
