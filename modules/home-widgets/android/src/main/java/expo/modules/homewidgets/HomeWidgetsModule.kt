package expo.modules.homewidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.net.Uri
import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Hands the widgets what they show, and reads and draws QR codes for the app. */
class HomeWidgetsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("HomeWidgets")

    Function("update") { json: String ->
      WidgetStore(context).save(json)
      MasantaWidget.refresh(context)
    }

    Function("pin") { widget: String ->
      val kind = MasantaWidget.ALL[widget]
      val manager = AppWidgetManager.getInstance(context)
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && kind != null && manager != null &&
        manager.isRequestPinAppWidgetSupported && manager.requestPinAppWidget(ComponentName(context, kind), null, null)
    }

    AsyncFunction("readQr") { uri: String ->
      QrPictures.read(context, Uri.parse(uri))?.let { mapOf("text" to it, "dots" to QrCodes.dots(it)) }
    }

    AsyncFunction("qrPicture") { dots: String, name: String -> QrPictures.save(context, dots, name).toString() }

    Function("bright") { on: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread {
        activity.window.attributes = activity.window.attributes.apply {
          screenBrightness = if (on) 1f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
      }
      Unit
    }
  }
}
