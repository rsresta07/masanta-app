package expo.modules.homewidgets

import android.content.Context
import org.json.JSONException
import org.json.JSONObject

/** What the widgets show, in the app's private storage. `src/data/widgets.ts` writes it; amounts are in it only when switched on. */
internal class WidgetStore(context: Context) {
  private val prefs = context.getSharedPreferences("home-widgets", Context.MODE_PRIVATE)

  fun save(json: String) = prefs.edit().putString("data", json).apply()

  private fun data(): JSONObject = try {
    JSONObject(prefs.getString("data", null) ?: "{}")
  } catch (_: JSONException) {
    JSONObject()
  }

  fun month(): JSONObject? = data().optJSONObject("month")

  fun goal(): JSONObject? = data().optJSONObject("goal")

  /** Whether the app has handed anything over yet. */
  val known: Boolean get() = prefs.contains("data")

  data class Code(val name: String, val dots: String)

  fun codes(): List<Code> {
    val list = data().optJSONArray("qrs") ?: return emptyList()
    return (0 until list.length()).mapNotNull { list.optJSONObject(it) }.map { Code(it.optString("name"), it.optString("dots")) }
  }

  /** The code one My QR widget shows, kept by name so it stays when others are added. Null without any codes. */
  fun shown(widget: Int): Code? {
    val codes = codes()
    return codes.find { it.name == prefs.getString("qr-$widget", null) } ?: codes.firstOrNull()
  }

  /** Moves that widget to another code. After the last comes the first. */
  fun turn(widget: Int, by: Int) {
    val codes = codes()
    if (codes.isEmpty()) return
    prefs.edit().putString("qr-$widget", codes[(codes.indexOf(shown(widget)) + by).mod(codes.size)].name).apply()
  }

  fun forget(widgets: IntArray) = prefs.edit().apply { for (id in widgets) remove("qr-$id") }.apply()
}
