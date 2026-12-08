package expo.modules.routevideo

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import java.io.File

/**
 * Feeds YUV 4:2:0 frames to the H.264 encoder through its input images (explicit timestamps,
 * so the video lasts exactly frames / fps however fast the device is) and muxes an MP4.
 */
internal object RouteVideoEncoder {
  private const val MIME = MediaFormat.MIMETYPE_VIDEO_AVC
  private const val BIT_RATE = 8_000_000
  private const val TIMEOUT_US = 10_000L
  private const val MAX_IDLE_POLLS = 500

  private class Yuv(val y: ByteArray, val u: ByteArray, val v: ByteArray)

  private class MuxState {
    var track = -1
    var started = false
  }

  fun encode(frames: List<String>, output: String, fps: Int, width: Int, height: Int): String {
    require(frames.isNotEmpty() && fps > 0 && width > 0 && height > 0) { "Invalid input" }
    val outFile = File(toPath(output))
    outFile.parentFile?.mkdirs()
    outFile.delete()

    val format = MediaFormat.createVideoFormat(MIME, width, height).apply {
      setInteger(
        MediaFormat.KEY_COLOR_FORMAT,
        MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible
      )
      setInteger(MediaFormat.KEY_BIT_RATE, BIT_RATE)
      setInteger(MediaFormat.KEY_FRAME_RATE, fps)
      setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        setInteger(MediaFormat.KEY_MAX_B_FRAMES, 0)
      }
    }
    val codec = MediaCodec.createEncoderByType(MIME)
    val muxer = MediaMuxer(outFile.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    val state = MuxState()
    val info = MediaCodec.BufferInfo()
    try {
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      codec.start()
      var lastPath: String? = null
      var yuv: Yuv? = null
      frames.forEachIndexed { index, path ->
        if (path != lastPath) {
          yuv = readFrame(path, width, height) ?: throw IllegalStateException("Cannot read frame $index")
          lastPath = path
        }
        val inputIndex = dequeueInput(codec, muxer, state, info)
        val image = codec.getInputImage(inputIndex) ?: throw IllegalStateException("No input image")
        writeImage(image, yuv!!, width, height)
        val ptsUs = index * 1_000_000L / fps
        codec.queueInputBuffer(inputIndex, 0, width * height * 3 / 2, ptsUs, 0)
        drain(codec, muxer, state, info, untilEndOfStream = false)
      }
      val eosIndex = dequeueInput(codec, muxer, state, info)
      val endUs = frames.size * 1_000_000L / fps
      codec.queueInputBuffer(eosIndex, 0, 0, endUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      drain(codec, muxer, state, info, untilEndOfStream = true)
    } finally {
      runCatching { codec.stop() }
      codec.release()
      if (state.started) runCatching { muxer.stop() }
      muxer.release()
    }
    return Uri.fromFile(outFile).toString()
  }

  private fun toPath(uriOrPath: String): String =
    if (uriOrPath.startsWith("file://")) Uri.parse(uriOrPath).path ?: uriOrPath else uriOrPath

  private fun dequeueInput(codec: MediaCodec, muxer: MediaMuxer, state: MuxState, info: MediaCodec.BufferInfo): Int {
    repeat(MAX_IDLE_POLLS) {
      val index = codec.dequeueInputBuffer(TIMEOUT_US)
      if (index >= 0) return index
      drain(codec, muxer, state, info, untilEndOfStream = false)
    }
    throw IllegalStateException("Encoder input timed out")
  }

  private fun drain(
    codec: MediaCodec,
    muxer: MediaMuxer,
    state: MuxState,
    info: MediaCodec.BufferInfo,
    untilEndOfStream: Boolean
  ) {
    var idle = 0
    while (true) {
      val index = codec.dequeueOutputBuffer(info, if (untilEndOfStream) TIMEOUT_US else 0L)
      when {
        index == MediaCodec.INFO_TRY_AGAIN_LATER -> {
          if (!untilEndOfStream) return
          idle += 1
          if (idle > MAX_IDLE_POLLS) throw IllegalStateException("Encoder output timed out")
        }
        index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
          check(!state.started) { "Output format changed twice" }
          state.track = muxer.addTrack(codec.outputFormat)
          muxer.start()
          state.started = true
        }
        index >= 0 -> {
          idle = 0
          val buffer = codec.getOutputBuffer(index)
          if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
          if (buffer != null && info.size > 0 && state.started) {
            buffer.position(info.offset)
            buffer.limit(info.offset + info.size)
            muxer.writeSampleData(state.track, buffer, info)
          }
          codec.releaseOutputBuffer(index, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
        }
      }
    }
  }

  /** Decodes a frame, scales it to the video size and converts it to YUV (BT.601). */
  private fun readFrame(path: String, width: Int, height: Int): Yuv? {
    val decoded = BitmapFactory.decodeFile(toPath(path)) ?: return null
    val bitmap =
      if (decoded.width == width && decoded.height == height) decoded
      else Bitmap.createScaledBitmap(decoded, width, height, true).also { decoded.recycle() }
    val argb = IntArray(width * height)
    bitmap.getPixels(argb, 0, width, 0, 0, width, height)
    bitmap.recycle()

    val chromaW = (width + 1) / 2
    val chromaH = (height + 1) / 2
    val y = ByteArray(width * height)
    val u = ByteArray(chromaW * chromaH)
    val v = ByteArray(chromaW * chromaH)
    for (row in 0 until height) {
      for (col in 0 until width) {
        val c = argb[row * width + col]
        val r = (c shr 16) and 0xFF
        val g = (c shr 8) and 0xFF
        val b = c and 0xFF
        y[row * width + col] = (((66 * r + 129 * g + 25 * b + 128) shr 8) + 16).toByte()
        if (row % 2 == 0 && col % 2 == 0) {
          val i = (row / 2) * chromaW + col / 2
          u[i] = (((-38 * r - 74 * g + 112 * b + 128) shr 8) + 128).toByte()
          v[i] = (((112 * r - 94 * g - 18 * b + 128) shr 8) + 128).toByte()
        }
      }
    }
    return Yuv(y, u, v)
  }

  private fun writeImage(image: Image, yuv: Yuv, width: Int, height: Int) {
    val planes = image.planes
    val chromaW = (width + 1) / 2
    val chromaH = (height + 1) / 2
    writePlane(planes[0], yuv.y, width, height)
    writePlane(planes[1], yuv.u, chromaW, chromaH)
    writePlane(planes[2], yuv.v, chromaW, chromaH)
  }

  private fun writePlane(plane: Image.Plane, data: ByteArray, w: Int, h: Int) {
    val buffer = plane.buffer
    val rowStride = plane.rowStride
    val pixelStride = plane.pixelStride
    for (row in 0 until h) {
      val base = row * rowStride
      if (pixelStride == 1) {
        buffer.position(base)
        buffer.put(data, row * w, w)
      } else {
        for (col in 0 until w) {
          buffer.put(base + col * pixelStride, data[row * w + col])
        }
      }
    }
  }
}
