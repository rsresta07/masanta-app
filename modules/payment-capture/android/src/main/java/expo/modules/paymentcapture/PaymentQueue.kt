package expo.modules.paymentcapture

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/** One app the person chose, or one sender in an app for messages. */
data class Source(val app: String, val sender: String)

/** What the person chose, kept where the listener can read it while the app is closed. */
class CaptureConfig(context: Context) {
  private val prefs = context.getSharedPreferences("payment_capture", Context.MODE_PRIVATE)

  val on: Boolean get() = prefs.getBoolean("on", false)
  val since: Long get() = prefs.getLong("since", 0)
  val sources: List<Source>
    get() {
      val list = JSONArray(prefs.getString("sources", "[]"))
      return (0 until list.length()).map { list.getJSONObject(it) }.map { Source(it.getString("app"), it.getString("sender").trim()) }
    }

  fun save(on: Boolean, since: Long, sources: List<Map<String, String>>) {
    val list = JSONArray()
    sources.forEach { list.put(JSONObject().put("app", it["app"] ?: "").put("sender", it["sender"] ?: "")) }
    prefs.edit().putBoolean("on", on).putLong("since", since).putString("sources", list.toString()).apply()
  }
}

/** Payments wait here, in the app's private storage, until the app is opened and takes them. */
class PaymentQueue private constructor(context: Context) : SQLiteOpenHelper(context, "payment-queue.db", null, 1) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE queue (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, app TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, posted_at INTEGER NOT NULL)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  fun add(key: String, app: String, sender: String, text: String, postedAt: Long) {
    val row = ContentValues().apply {
      put("key", key)
      put("app", app)
      put("sender", sender)
      put("text", text)
      put("posted_at", postedAt)
    }
    writableDatabase.insertWithOnConflict("queue", null, row, SQLiteDatabase.CONFLICT_IGNORE)
  }

  fun all(): List<Map<String, Any>> =
    readableDatabase.rawQuery("SELECT id, key, app, sender, text, posted_at FROM queue ORDER BY id LIMIT 500", null).use { c ->
      buildList {
        while (c.moveToNext()) {
          add(
            mapOf(
              "id" to c.getLong(0).toDouble(),
              "key" to c.getString(1),
              "app" to c.getString(2),
              "sender" to c.getString(3),
              "text" to c.getString(4),
              "postedAt" to c.getLong(5).toDouble()
            )
          )
        }
      }
    }

  /** Forgets what the app has taken over. */
  fun forget(upToId: Long) {
    writableDatabase.delete("queue", "id <= ?", arrayOf(upToId.toString()))
  }

  companion object {
    @Volatile private var one: PaymentQueue? = null

    /** The listener and the app share one connection. */
    fun of(context: Context): PaymentQueue = one ?: synchronized(this) {
      one ?: PaymentQueue(context.applicationContext).also { one = it }
    }
  }
}
