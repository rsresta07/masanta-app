package expo.modules.homewidgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import android.text.TextPaint
import android.text.TextUtils
import java.io.File

internal object QrPictures {
  private const val LARGEST = 2000

  /** Finds a QR code in the person's picture, which is only read. A second try at half the size helps with blurred photos. */
  fun read(context: Context, uri: Uri): String? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open(context, uri) { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var step = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / step > LARGEST) step *= 2
    for (sample in listOf(step, step * 2)) {
      val options = BitmapFactory.Options().apply { inSampleSize = sample }
      val picture = open(context, uri) { BitmapFactory.decodeStream(it, null, options) } ?: return null
      val pixels = IntArray(picture.width * picture.height)
      picture.getPixels(pixels, 0, picture.width, 0, 0, picture.width, picture.height)
      val (width, height) = picture.width to picture.height
      picture.recycle()
      // See-through parts count as white, or a logo with a clear background reads as black.
      for (i in pixels.indices) if (pixels[i] ushr 24 == 0) pixels[i] = QrCodes.WHITE
      QrCodes.read(width, height, pixels)?.let { return it }
    }
    return null
  }

  private fun <T> open(context: Context, uri: Uri, read: (java.io.InputStream) -> T): T? = context.contentResolver.openInputStream(uri)?.use(read)

  /** RGB_565 is half the memory; black and white need no more. */
  fun draw(dots: String, side: Int): Bitmap {
    val (width, pixels) = QrCodes.pixels(dots, side)
    return Bitmap.createBitmap(pixels, width, width, Bitmap.Config.RGB_565)
  }

  /** A PNG with the name under the code, to send to someone. */
  fun save(context: Context, dots: String, name: String): Uri {
    val code = draw(dots, 1000)
    val bottom = 120
    val page = Bitmap.createBitmap(code.width, code.height + bottom, Bitmap.Config.RGB_565)
    val canvas = Canvas(page)
    canvas.drawColor(Color.WHITE)
    canvas.drawBitmap(code, 0f, 0f, null)
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.BLACK
      textSize = 48f
      textAlign = Paint.Align.CENTER
      isFakeBoldText = true
    }
    val text = TextUtils.ellipsize(name, paint, code.width * 0.9f, TextUtils.TruncateAt.END).toString()
    canvas.drawText(text, code.width / 2f, code.height + 40f, paint)
    val file = File(context.cacheDir, "masanta-qr.png")
    file.outputStream().use { page.compress(Bitmap.CompressFormat.PNG, 100, it) }
    return Uri.fromFile(file)
  }
}
