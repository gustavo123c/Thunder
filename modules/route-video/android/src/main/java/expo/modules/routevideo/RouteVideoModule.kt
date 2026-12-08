package expo.modules.routevideo

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Encodes the frames of the route video (JPEG files captured from the share card) into an
 * H.264 MP4. Repeated paths are decoded once and queued again.
 */
class RouteVideoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ThunderRouteVideo")

    AsyncFunction("encodeFrames") { frames: List<String>, output: String, fps: Int, width: Int, height: Int ->
      RouteVideoEncoder.encode(frames, output, fps, width, height)
    }
  }
}
