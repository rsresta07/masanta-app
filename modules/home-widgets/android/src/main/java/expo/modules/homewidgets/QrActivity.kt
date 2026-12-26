package expo.modules.homewidgets

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * One QR code over the whole screen, as bright as it goes. Opened from the widget without the app lock, so it knows
 * only the codes chosen for the widget and leads nowhere else. A tap closes it.
 */
class QrActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    val code = WidgetStore(this).codes().find { it.name == intent.getStringExtra(NAME) } ?: return finish()
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    window.attributes = window.attributes.apply { screenBrightness = 1f }
    val picture = ImageView(this).apply {
      // Without smoothing the edges stay sharp.
      setImageDrawable(BitmapDrawable(resources, QrPictures.draw(code.dots, 1000)).apply { isFilterBitmap = false })
      adjustViewBounds = true
      contentDescription = "QR ${code.name}"
    }
    val name = TextView(this).apply {
      text = code.name
      textSize = 24f
      gravity = Gravity.CENTER
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.BLACK)
    }
    setContentView(LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.WHITE)
      val edge = (16 * resources.displayMetrics.density).toInt()
      setPadding(edge, edge, edge, edge)
      addView(picture, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
      addView(name, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
      setOnClickListener { finish() }
    })
  }

  // Put away, it is gone: it must not still be there when someone else picks up the phone.
  override fun onStop() {
    super.onStop()
    if (!isChangingConfigurations) finish()
  }

  internal companion object {
    const val NAME = "name"
  }
}
