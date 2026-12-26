package expo.modules.paymentcapture

import android.app.Notification
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import java.security.MessageDigest

/**
 * Android calls this for every notification once the person gave access. Whatever is not from a chosen app or
 * sender, has no amount in it, or holds a login code is dropped at once and never stored.
 */
class PaymentListener : NotificationListenerService() {
  override fun onListenerConnected() {
    current = this
    // Payments that came in while Android had stopped this service, if they are still in the list.
    try {
      activeNotifications?.forEach { look(it) }
    } catch (e: Exception) {
      Log.w(TAG, "Could not look at earlier notifications", e)
    }
  }

  override fun onListenerDisconnected() {
    current = null
  }

  override fun onDestroy() {
    current = null
    super.onDestroy()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    try {
      look(sbn)
    } catch (e: Exception) {
      Log.w(TAG, "Could not read a notification", e)
    }
  }

  private fun look(sbn: StatusBarNotification) {
    val config = CaptureConfig(this)
    if (!config.on || sbn.packageName == packageName) return
    val sources = config.sources.filter { it.app == sbn.packageName }
    if (sources.isEmpty()) return
    if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return // repeats what its parts say

    for (m in messagesOf(sbn)) {
      if (m.at < config.since) continue
      if (sources.none { it.sender.isEmpty() || it.sender.equals(m.sender.trim(), ignoreCase = true) }) continue
      if (!MONEY.containsMatchIn(m.text) || CODE.containsMatchIn(m.text)) continue
      PaymentQueue.of(this).add(keyOf(sbn.packageName, m), sbn.packageName, m.sender.trim(), m.text.take(MAX_TEXT), m.at)
    }
  }

  companion object {
    private const val TAG = "PaymentCapture"
    private const val MAX_TEXT = 1000
    private val MONEY = Regex("(?:\\b(?:npr|nrs?|rs)(?![a-z])|रु|रू)\\W{0,3}\\d|\\d\\s*(?:npr|rupees)\\b", RegexOption.IGNORE_CASE)
    private val CODE = Regex("\\b(?:otp|one[- ]?time|verification code|passcode)\\b", RegexOption.IGNORE_CASE)

    /** Set while Android has the listener running. */
    @Volatile
    var current: PaymentListener? = null
      private set

    private data class Message(val sender: String, val text: String, val at: Long)

    /** The same message gives the same key, so a notification that is shown again is not a second payment. */
    private fun keyOf(app: String, m: Message): String {
      val digest = MessageDigest.getInstance("SHA-256").digest("$app|${m.sender}|${m.at}|${m.text}".toByteArray())
      return digest.take(16).joinToString("") { "%02x".format(it) }
    }

    /** Apps for messages put several in one notification, each with its own time. Others have one text. */
    private fun messagesOf(sbn: StatusBarNotification): List<Message> {
      val extras = sbn.notification.extras ?: return emptyList()
      val title = (extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: extras.getCharSequence(Notification.EXTRA_TITLE))?.toString() ?: ""
      val list = parcelables(extras).filterIsInstance<Bundle>().mapNotNull { b ->
        val text = b.getCharSequence("text")?.toString() ?: return@mapNotNull null
        Message(title, text, b.getLong("time", sbn.postTime))
      }
      if (list.isNotEmpty()) return list
      val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: return emptyList()
      val at = sbn.notification.`when`.takeIf { it > 0 } ?: sbn.postTime
      // Wallets often put half of it in the title: "Payment successful".
      return listOf(Message(title, if (title.isEmpty()) text else "$title\n$text", at))
    }

    @Suppress("DEPRECATION")
    private fun parcelables(extras: Bundle): Array<out Parcelable> =
      (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) extras.getParcelableArray(Notification.EXTRA_MESSAGES, Parcelable::class.java) else extras.getParcelableArray(Notification.EXTRA_MESSAGES)) ?: emptyArray()

    /** Who wrote the notifications that an app shows right now, so the person can pick a sender. Nothing is stored. */
    fun sendersNow(app: String): List<String> =
      try {
        current?.activeNotifications.orEmpty()
          .filter { it.packageName == app && it.notification.flags and Notification.FLAG_GROUP_SUMMARY == 0 }
          .flatMap { messagesOf(it) }.map { it.sender.trim() }.filter { it.isNotEmpty() }.distinct().take(20)
      } catch (e: Exception) {
        emptyList()
      }
  }
}
