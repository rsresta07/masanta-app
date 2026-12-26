package expo.modules.paymentcapture

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.provider.Telephony
import android.service.notification.NotificationListenerService
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Tells the listener what to look for, and hands over what it found. */
class PaymentCaptureModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PaymentCapture")

    Function("isAllowed") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    Function("openAccess") {
      val own = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
        .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, listener().flattenToString())
      val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      try {
        open(if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) own else list)
      } catch (_: ActivityNotFoundException) {
        open(list) // some phones only have the list of all apps
      }
    }

    // Where Android 13 and newer hide "Allow restricted settings".
    Function("openAppInfo") {
      open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
    }

    // Every app with an icon, whether it is one for messages, which needs a sender too, and which one gets the SMS.
    AsyncFunction("listApps") {
      val pm = context.packageManager
      val texting = pm.queryIntentActivities(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:")), 0).map { it.activityInfo.packageName }.toSet()
      val sms = Telephony.Sms.getDefaultSmsPackage(context)
      pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        .distinctBy { it.activityInfo.packageName }
        .filter { it.activityInfo.packageName != context.packageName }
        .map { mapOf("app" to it.activityInfo.packageName, "label" to it.loadLabel(pm).toString(), "texting" to (it.activityInfo.packageName in texting || it.activityInfo.packageName == sms), "sms" to (it.activityInfo.packageName == sms)) }
        .sortedBy { (it["label"] as String).lowercase() }
    }

    Function("sendersNow") { app: String -> PaymentListener.sendersNow(app) }

    Function("configure") { on: Boolean, since: Double, sources: List<Map<String, String>> ->
      CaptureConfig(context).save(on, since.toLong(), sources)
    }

    // Reads what is in the notification list now, and says what became of each message from a chosen app.
    AsyncFunction("lookAgain") {
      val seen = try {
        PaymentListener.lookAgain()
      } catch (_: SecurityException) {
        null // access was just taken away
      }
      // Android sometimes leaves the listener stopped, for example after an update of the app.
      if (seen == null && CaptureConfig(context).on && NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)) {
        NotificationListenerService.requestRebind(listener())
      }
      mapOf("running" to (seen != null), "seen" to (seen ?: emptyList()))
    }

    AsyncFunction("waiting") { PaymentQueue.of(context).all() }

    AsyncFunction("forget") { upToId: Double -> PaymentQueue.of(context).forget(upToId.toLong()) }
  }

  private fun listener() = ComponentName(context, PaymentListener::class.java)

  private fun open(intent: Intent) = context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
