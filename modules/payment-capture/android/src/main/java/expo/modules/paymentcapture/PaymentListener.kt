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

  /** Keeps the payments in one notification. Says of each message in it what became of it, for `lookAgain`. */
  private fun look(sbn: StatusBarNotification, tell: (sender: String, why: String) -> Unit = { _, _ -> }) {
    val config = CaptureConfig(this)
    if (!config.on || sbn.packageName == packageName) return
    val sources = config.sources.filter { it.app == sbn.packageName }
    if (sources.isEmpty()) return
    if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return // repeats what its parts say

    for (m in messagesOf(sbn)) {
      val sender = clean(m.sender)
      val text = clean(m.text)
      val why = when {
        sources.none { it.sender.isEmpty() || nameKey(it.sender) == nameKey(sender) } -> "sender"
        m.at < config.since -> "early"
        CODE.containsMatchIn(text) -> "code"
        !MONEY.containsMatchIn(text) -> "amount"
        else -> "kept"
      }
      if (why == "kept") PaymentQueue.of(this).add(keyOf(sbn.packageName, m), sbn.packageName, sender, text.take(MAX_TEXT), m.at)
      tell(sender, why)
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

    /** Invisible marks that apps for messages put around names and numbers. */
    private val MARKS = Regex("[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]")
    private fun clean(s: String) = s.replace(MARKS, "").trim()

    /** "LAXMI_ALERT", "Laxmi Alert" and "laxmi-alert" are one sender. The same as `nameKey` in src/data/captured.ts. */
    private fun nameKey(s: String): String {
      val name = clean(s).lowercase()
      return name.filter { it.isLetterOrDigit() }.ifEmpty { name }
    }

    /**
     * Looks at what is in the notification list now: a sender may have been chosen after its message came. A message
     * keeps its key, so none is added twice. Null when Android does not have the listener running.
     */
    fun lookAgain(): List<Map<String, String>>? {
      val listener = current ?: return null
      return buildList {
        listener.activeNotifications?.forEach { sbn ->
          listener.look(sbn) { sender, why -> add(mapOf("app" to sbn.packageName, "sender" to sender, "why" to why)) }
        }
      }
    }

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
          .flatMap { messagesOf(it) }.map { clean(it.sender) }.filter { it.isNotEmpty() }.distinct().take(20)
      } catch (e: Exception) {
        emptyList()
      }
  }
}
