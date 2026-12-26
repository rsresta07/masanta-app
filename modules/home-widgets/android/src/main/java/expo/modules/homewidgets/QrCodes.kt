package expo.modules.homewidgets

import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.EncodeHintType
import com.google.zxing.LuminanceSource
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.google.zxing.qrcode.encoder.Encoder

/** QR codes without anything of Android, so it can be run on a computer too. */
internal object QrCodes {
  /** The text of the QR code in a picture, or null. */
  fun read(width: Int, height: Int, pixels: IntArray): String? {
    val picture = RGBLuminanceSource(width, height, pixels)
    val hints = mapOf(DecodeHintType.TRY_HARDER to true)
    for (source in listOf<LuminanceSource>(picture, picture.invert())) {
      for (binarizer in listOf(HybridBinarizer(source), GlobalHistogramBinarizer(source))) {
        try {
          return QRCodeReader().decode(BinaryBitmap(binarizer), hints).text.ifEmpty { null }
        } catch (_: ReaderException) {
          // the next way may work
        }
      }
    }
    return null
  }

  /** Draws a text as a clean QR code: every module, row by row, 1 for dark. */
  fun dots(text: String): String {
    // Without this a scanner has to guess what letters outside ASCII mean.
    val hints = if (text.all { it.code < 128 }) emptyMap<EncodeHintType, Any>() else mapOf(EncodeHintType.CHARACTER_SET to "UTF-8")
    val code = Encoder.encode(text, ErrorCorrectionLevel.M, hints).matrix
    return buildString {
      for (y in 0 until code.height) for (x in 0 until code.width) append(if (code.get(x, y).toInt() == 1) '1' else '0')
    }
  }

  const val QUIET = 4

  fun size(dots: String) = Math.round(Math.sqrt(dots.length.toDouble())).toInt()

  /** Pixels of a square picture with an empty border, at most `side` wide, every module equally large. */
  fun pixels(dots: String, side: Int): Pair<Int, IntArray> {
    val n = size(dots)
    val scale = maxOf(1, side / (n + 2 * QUIET))
    val width = (n + 2 * QUIET) * scale
    val out = IntArray(width * width) { WHITE }
    for (y in 0 until n) for (x in 0 until n) {
      if (dots[y * n + x] != '1') continue
      for (dy in 0 until scale) {
        val from = ((y + QUIET) * scale + dy) * width + (x + QUIET) * scale
        out.fill(BLACK, from, from + scale)
      }
    }
    return width to out
  }

  const val WHITE = -0x1
  const val BLACK = -0x1000000
}
